import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { API_URL } from './config';
import { storage } from './storage';

/**
 * Medicine alarms ("ওষুধ খাওয়ার সময়").
 * The main branch sets the list; this phone turns it into local alarms
 * (exact time, works without internet). The server is told how far ahead the alarms
 * are set, so it only sends a backup notification when the phone has not set them.
 */

const isWeb = Platform.OS === 'web';
export const remindersSupported = !isWeb;
export const MEDICINE_CHANNEL = 'medicine';
const DAYS_AHEAD = 14; // alarms are set this many days ahead (renewed each time the app opens)
const MAX_ALARMS = 300; // phones limit how many can wait at once

export const MEAL_BN = { before: 'খাবারের আগে', after: 'খাবারের পরে', with: 'খাবারের সাথে', empty: 'খালি পেটে' };
export const MEAL_EN = { before: 'Before meal', after: 'After meal', with: 'With meal', empty: 'Empty stomach' };

/** "21:00" -> "9:00 PM" */
export const ampm = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

/** Dhaka "today" as YYYY-MM-DD and the time as HH:MM */
export const dhakaNow = () => {
  const iso = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
  return { date: iso.slice(0, 10), hhmm: iso.slice(11, 16) };
};
const addDays = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** the moment "YYYY-MM-DD HH:MM" happens in Dhaka */
const dhakaMoment = (ymd, hhmm) => new Date(`${ymd}T${hhmm}:00+06:00`);

export const doseLine = (r) => [r.medicineName, r.dose, r.meal ? MEAL_BN[r.meal] : null].filter(Boolean).join(' · ');

/** reminders that ring on this day */
export const onDay = (list, ymd) => (list || []).filter((r) => r.isActive && r.startDate <= ymd && (!r.endDate || r.endDate >= ymd));

/** "08:00" -> [reminders] for one day, sorted by time */
export const scheduleOf = (list, ymd) => {
  const map = new Map();
  for (const r of onDay(list, ymd)) for (const t of r.times) map.set(t, [...(map.get(t) || []), r]);
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([time, meds]) => ({ time, meds }));
};

/** Android: a loud channel for medicine alarms */
export async function ensureMedicineChannel() {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(MEDICINE_CHANNEL, {
      name: 'Medicine alarms (ওষুধের সময়)',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 800, 400, 800, 400, 800],
      lightColor: '#7C3AED',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true,
      enableVibrate: true,
    });
  } catch {
    // old Android: the default channel still works
  }
}

/** are alarms allowed on this phone? asks once when `ask` is true */
export async function alarmPermission(ask = false) {
  if (isWeb) return 'unsupported';
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && ask) ({ status } = await Notifications.requestPermissionsAsync());
    return status;
  } catch {
    return 'unsupported';
  }
}

/**
 * Android 12+: may this phone ring at the exact minute? Without it the alarm can come some minutes late.
 * ask = opens the phone's "Alarms & reminders" setting. Resolves true / false.
 */
export async function exactAlarmAllowed(ask = false) {
  if (Platform.OS !== 'android') return true;
  try {
    let { status } = await Notifications.getExactAlarmPermissionsAsync();
    if (status !== 'granted' && ask) ({ status } = await Notifications.requestExactAlarmPermissionsAsync());
    return status === 'granted';
  } catch {
    // an older build of the app without the permission: nothing to ask for
    return true;
  }
}

const post = (authToken, path, body) =>
  fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${authToken}` },
    body: JSON.stringify(body),
  }).catch(() => null);

/** remove the alarms this app set before (orders and other notifications stay) */
async function cancelMedicineAlarms() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all.filter((n) => n?.content?.data?.kind === 'medicine').map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

let running = null;
let lastList = []; // last list seen in this session (for the alarm screen)
/**
 * Get the latest list from the main branch and set the phone's alarms.
 * Returns { list, version, until, scheduled, permission } (list is returned even when alarms can't be set).
 */
export function syncReminders(authToken, { ask = false } = {}) {
  if (!authToken) return Promise.resolve(null);
  if (running) return running;
  running = (async () => {
    const res = await fetch(`${API_URL}/shop/reminders`, {
      headers: { accept: 'application/json', authorization: `Bearer ${authToken}` },
    }).catch(() => null);
    const json = res && res.ok ? await res.json().catch(() => null) : null;
    if (!json?.data) return null;
    const { version, reminders = [] } = json.data;
    lastList = reminders;
    if (!remindersSupported) return { list: reminders, version, scheduled: 0, permission: 'unsupported' };

    const permission = await alarmPermission(ask);
    if (permission !== 'granted') return { list: reminders, version, scheduled: 0, permission };
    await ensureMedicineChannel();
    await cancelMedicineAlarms();

    const { date: today } = dhakaNow();
    const perDay = Math.max(1, scheduleOf(reminders, today).length || new Set(reminders.flatMap((r) => r.times)).size);
    const days = Math.max(1, Math.min(DAYS_AHEAD, Math.floor(MAX_ALARMS / perDay)));
    const now = Date.now();
    let scheduled = 0;
    let until = addDays(today, days - 1);
    for (let i = 0; i < days; i += 1) {
      const ymd = addDays(today, i);
      for (const { time, meds } of scheduleOf(reminders, ymd)) {
        const at = dhakaMoment(ymd, time);
        if (at.getTime() <= now + 15000) continue;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `💊 ওষুধ খাওয়ার সময় · ${ampm(time)}`,
            body: meds.map(doseLine).join('\n'),
            sound: 'default',
            priority: Notifications.AndroidNotificationPriority.MAX,
            data: { kind: 'medicine', date: ymd, time, ids: meds.map((m) => m.id), url: '/customer/reminders' },
          },
          // alarmClock: the phone's battery saver can't delay it (falls back to a normal one without the permission)
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: MEDICINE_CHANNEL, delivery: 'alarmClock' },
        });
        scheduled += 1;
      }
    }
    // nothing left to ring: the list is still "set" up to the last day we looked at
    await post(authToken, '/shop/reminders/synced', { version, until });
    return { list: reminders, version, until, scheduled, permission };
  })().finally(() => {
    running = null;
  });
  return running;
}

/** after the list was changed on this phone: a sync that is already running may still have the old list */
export async function resyncReminders(authToken) {
  if (running) await running.catch(() => null);
  return syncReminders(authToken);
}

/** stop all medicine alarms on this phone (logout) */
export async function clearMedicineAlarms() {
  if (!remindersSupported) return;
  try {
    await cancelMedicineAlarms();
    lastList = [];
  } catch {
    // ignore
  }
}

/** the last list this app saw (for the alarm screen) */
export const cachedReminders = () => lastList;

/* ---- "I took it" ticks, kept on the phone for each day ---- */
const takenKey = (ymd) => `med-taken-${ymd}`;
export async function getTaken(ymd) {
  try {
    return JSON.parse((await storage.get(takenKey(ymd))) || '[]');
  } catch {
    return [];
  }
}
export async function setTaken(ymd, keys) {
  await storage.set(takenKey(ymd), JSON.stringify(keys.slice(-60)));
}
