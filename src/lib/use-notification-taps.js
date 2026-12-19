import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { pushSupported } from './push';

/**
 * When the person taps an order notification, open the screen in its data.url
 * (e.g. /customer/order/abc or /pharmacy/order/abc). allowedPrefix: only links for the current login.
 */
export function useNotificationTaps(allowedPrefix) {
  const router = useRouter();
  const handled = useRef(null);

  useEffect(() => {
    if (!pushSupported || Platform.OS === 'web' || !allowedPrefix) return undefined;
    const open = (response) => {
      const id = response?.notification?.request?.identifier;
      const url = response?.notification?.request?.content?.data?.url;
      if (!url || typeof url !== 'string' || handled.current === id) return;
      handled.current = id;
      if (!url.startsWith(allowedPrefix)) return;
      // the "Confirm" button on a new-order notification: open the order and confirm it there
      // (the order screen shows who got there first if someone else already confirmed)
      if (response?.actionIdentifier === 'confirm') {
        Notifications.dismissNotificationAsync(id).catch(() => {});
        router.push(`${url}${url.includes('?') ? '&' : '?'}confirm=1`);
        return;
      }
      router.push(url);
    };
    // the app was opened from a notification
    Notifications.getLastNotificationResponseAsync()
      .then(open)
      .catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [allowedPrefix, router]);
}
