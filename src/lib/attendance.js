import { Linking, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { storage } from './storage';

/**
 * Staff attendance: read what proves the phone is at the pharmacy.
 *  - Wi-Fi name (SSID) + the router's own id (BSSID). Android and iPhone only give these with
 *    location permission and location turned on; iPhone also needs the "Access Wi-Fi Information" entitlement (app.json).
 *  - GPS position (and whether it is fake: Android tells us).
 *  - A fixed id for this phone, so a staff member can't check in for someone else from their own phone.
 * The server decides; nothing here is trusted on its own.
 */

// NetInfo only reads the Wi-Fi name when asked to
NetInfo.configure({ shouldFetchWiFiSSID: true });

const DEVICE_KEY = 'netro_attendance_device_id';

const randomId = () => `rnd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** Same id every time on this phone (Android: survives reinstall; iPhone: until all our apps are removed) */
export async function getDeviceId() {
  try {
    if (Platform.OS === 'android') {
      const id = Application.getAndroidId();
      if (id) return `and-${id}`;
    } else if (Platform.OS === 'ios') {
      const id = await Application.getIosIdForVendorAsync();
      if (id) return `ios-${id}`;
    }
  } catch {
    // fall back to our own id below
  }
  let saved = await storage.get(DEVICE_KEY);
  if (!saved) {
    saved = randomId();
    await storage.set(DEVICE_KEY, saved);
  }
  return saved;
}

export const deviceName = () => [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || Platform.OS;

/** Location permission (needed for the Wi-Fi name too). Returns 'granted' | 'denied' | 'blocked' */
export async function ensureLocationPermission() {
  const cur = await Location.getForegroundPermissionsAsync();
  if (cur.status === 'granted') return 'granted';
  if (cur.status === 'denied' && cur.canAskAgain === false) return 'blocked';
  const res = await Location.requestForegroundPermissionsAsync();
  if (res.status === 'granted') return 'granted';
  return res.canAskAgain === false ? 'blocked' : 'denied';
}

export const openAppSettings = () => Linking.openSettings().catch(() => {});

/** { connected, ssid, bssid } of the Wi-Fi the phone is on now */
export async function readWifi() {
  const s = await NetInfo.fetch('wifi');
  const on = s?.type === 'wifi' && s?.isConnected;
  return { connected: Boolean(on), ssid: on ? s.details?.ssid ?? null : null, bssid: on ? s.details?.bssid ?? null : null };
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/** fresh GPS fix: { lat, lng, accuracy, mocked } or null */
export async function readLocation() {
  const servicesOn = await Location.hasServicesEnabledAsync().catch(() => true);
  if (!servicesOn) return { off: true };
  let loc = null;
  try {
    loc = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: true }), 15000);
  } catch {
    loc = await Location.getLastKnownPositionAsync({ maxAge: 60000, requiredAccuracy: 200 }).catch(() => null);
  }
  if (!loc?.coords) return null;
  return {
    lat: loc.coords.latitude,
    lng: loc.coords.longitude,
    accuracy: loc.coords.accuracy ?? null,
    mocked: loc.mocked === true,
  };
}

/**
 * Everything the server needs for check-in / check-out / saving the Wi-Fi.
 * Throws an Error with .code when something on the phone must be fixed first.
 */
export async function collectProof() {
  const perm = await ensureLocationPermission();
  if (perm !== 'granted') {
    const e = new Error(
      perm === 'blocked'
        ? 'লোকেশন পারমিশন বন্ধ করা আছে। সেটিংসে গিয়ে Netro Pharmacy-কে লোকেশন দিন (Wi-Fi-এর নাম পড়তেও এটা লাগে)।'
        : 'হাজিরার জন্য লোকেশন পারমিশন লাগবে (Wi-Fi-এর নাম পড়তেও এটা লাগে)।'
    );
    e.code = perm === 'blocked' ? 'PERMISSION_BLOCKED' : 'PERMISSION_DENIED';
    throw e;
  }
  const [wifi, loc, deviceId] = await Promise.all([readWifi(), readLocation(), getDeviceId()]);
  if (loc?.off) {
    const e = new Error('ফোনের লোকেশন (GPS) বন্ধ। লোকেশন অন করে আবার চেষ্টা করুন।');
    e.code = 'LOCATION_OFF';
    throw e;
  }
  return {
    ssid: wifi.ssid,
    bssid: wifi.bssid,
    lat: loc?.lat ?? null,
    lng: loc?.lng ?? null,
    accuracy: loc?.accuracy ?? null,
    mocked: loc?.mocked === true,
    deviceId,
    deviceName: deviceName(),
    platform: Platform.OS,
    appVersion: Constants.expoConfig?.version || null,
  };
}

/** problems the person can fix in the phone's settings */
export const SETTINGS_FIX_CODES = ['PERMISSION_BLOCKED'];

/** "09:10" -> "9:10 AM" */
export const prettyHHMM = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/** time of an ISO date in Dhaka, "9:04 AM" */
export const dhakaTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' });
  } catch {
    const d = new Date(new Date(iso).getTime() + 6 * 3600000);
    return prettyHHMM(`${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`);
  }
};

export const minutesText = (m) => {
  const n = Number(m) || 0;
  if (n < 60) return `${n} মিনিট`;
  const h = Math.floor(n / 60);
  return n % 60 ? `${h} ঘণ্টা ${n % 60} মিনিট` : `${h} ঘণ্টা`;
};

export const DAY_STATUS = {
  present: { label: 'উপস্থিত', fg: '#00592A', bg: '#E3F4EA' },
  late: { label: 'দেরি', fg: '#B45309', bg: '#FEF3C7' },
  absent: { label: 'অনুপস্থিত', fg: '#E50914', bg: '#FDE8E9' },
  leave: { label: 'ছুটি', fg: '#085CA8', bg: '#E4EEF8' },
  off_day: { label: 'সাপ্তাহিক ছুটি', fg: '#475569', bg: '#f1f5f9' },
  not_yet: { label: 'এখনো আসেনি', fg: '#475569', bg: '#f1f5f9' },
  not_tracked: { label: '—', fg: '#475569', bg: '#f1f5f9' },
  upcoming: { label: '—', fg: '#475569', bg: '#f1f5f9' },
};

export const FLAG_LABELS = {
  weak_wifi: 'রাউটার আইডি পাওয়া যায়নি',
  low_accuracy: 'GPS দুর্বল',
  shared_device: 'অন্য স্টাফের ফোন',
  off_day_work: 'ছুটির দিনে কাজ',
  edited: 'হাতে বদলানো',
  unverified: 'যাচাই ছাড়া',
};
