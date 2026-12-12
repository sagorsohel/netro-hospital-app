import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useDispatch, useSelector } from 'react-redux';
import { baseApi } from '../store/api/baseApi';
import { cachedReminders, scheduleOf, syncReminders } from './reminders';

/**
 * Customer app: keeps the medicine alarms up to date and shows the alarm screen.
 * - sets the alarms when the app opens / comes back to the front / the pharmacy changes the list
 * - when an alarm (or the server's backup notification) arrives while the app is open: full-screen alarm
 */
export function useMedicineAlarms() {
  const token = useSelector((s) => s.auth.token);
  const dispatch = useDispatch();
  const [alarm, setAlarm] = useState(null);

  const sync = useCallback(
    async (opts) => {
      const r = await syncReminders(token, opts);
      if (r) dispatch(baseApi.util.invalidateTags(['CuReminders']));
      return r;
    },
    [token, dispatch]
  );

  useEffect(() => {
    if (!token) return undefined;
    sync({ ask: false });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') sync({ ask: false });
    });
    return () => sub.remove();
  }, [token, sync]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const sub = Notifications.addNotificationReceivedListener((n) => {
      const data = n?.request?.content?.data || {};
      if (data.type === 'reminders_sync') {
        sync({ ask: false });
        return;
      }
      if (data.kind === 'medicine' || data.kind === 'medicine-snooze' || data.type === 'medicine_time') {
        const list = cachedReminders();
        const today = data.date;
        const slot = scheduleOf(list, today).find((x) => x.time === data.time);
        const meds = slot?.meds?.length
          ? data.ids?.length
            ? slot.meds.filter((m) => data.ids.includes(m.id))
            : slot.meds
          : // list not loaded yet: show the lines from the notification
            String(n.request.content.body || '')
              .split('\n')
              .filter(Boolean)
              .map((line, i) => ({ id: `n${i}`, medicineName: line }));
        if (meds.length) setAlarm({ date: data.date, time: data.time, meds });
      }
    });
    return () => sub.remove();
  }, [sync]);

  return { alarm, closeAlarm: () => setAlarm(null), sync };
}
