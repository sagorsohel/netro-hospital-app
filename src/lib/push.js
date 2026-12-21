import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { API_URL } from './config';

/**
 * Push notifications (order updates for customers, new orders for the pharmacy).
 * They work in the installed app (APK from `eas build`). Expo Go and the web are skipped quietly.
 */
const isWeb = Platform.OS === 'web';
const inExpoGo = Constants.executionEnvironment === 'storeClient';
export const pushSupported = !isWeb && !inExpoGo;

if (pushSupported) {
  // show the banner even while the app is open
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let lastToken = null;

/** Ask for permission and get this phone's Expo push token (null when not possible) */
export async function getPushToken() {
  if (!pushSupported || !Device.isDevice) return null;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('orders', {
        name: 'Orders',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#008A3D',
        sound: 'default',
      });
      // pharmacy staff & riders: a new app order rings with its own sound (assets/sounds/new_order.wav).
      // Android can't change a channel's sound later, so this is a separate channel.
      await Notifications.setNotificationChannelAsync('new-orders', {
        name: 'New app orders',
        description: 'Rings when a customer orders from the app',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 400, 200, 400, 200, 400],
        lightColor: '#008A3D',
        sound: 'new_order.wav',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        bypassDnd: false,
      });
      // customer: price sent, confirmed, on the way, delivered (assets/sounds/order_update.wav)
      await Notifications.setNotificationChannelAsync('order-updates', {
        name: 'Order updates',
        description: 'Rings when the pharmacy sets a price or updates your order',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 300, 150, 300],
        lightColor: '#008A3D',
        sound: 'order_update.wav',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        bypassDnd: false,
      });
    }
    // "Confirm" button right on the new-order notification (opens the app and confirms)
    await Notifications.setNotificationCategoryAsync('new_order', [
      { identifier: 'confirm', buttonTitle: '✅ Confirm', options: { opensAppToForeground: true } },
      { identifier: 'open', buttonTitle: 'View · দেখুন', options: { opensAppToForeground: true } },
    ]).catch(() => {});
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return data || null;
  } catch {
    // no Google Play services, no internet, … : the app works without push
    return null;
  }
}

const call = (method, authToken, body) =>
  fetch(`${API_URL}/push-tokens`, {
    method,
    headers: { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${authToken}` },
    body: JSON.stringify(body),
  }).catch(() => null);

/** After login: tell the server where to send this person's notifications */
export async function registerPush(authToken) {
  if (!authToken) return;
  const token = await getPushToken();
  if (!token) return;
  lastToken = token;
  await call('POST', authToken, { token, platform: Platform.OS });
}

/** Before logout: stop notifications to this phone */
export async function unregisterPush(authToken) {
  if (!pushSupported || !authToken) return;
  const token = lastToken || (await getPushToken());
  if (token) await call('DELETE', authToken, { token });
  lastToken = null;
}
