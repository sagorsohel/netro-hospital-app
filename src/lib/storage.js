import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// The login token is kept in the phone's secure storage (Keychain / Keystore).
// Web has no secure storage, so the browser's localStorage is used there.
const isWeb = Platform.OS === 'web';

export const storage = {
  async get(key) {
    try {
      if (isWeb) return globalThis.localStorage?.getItem(key) ?? null;
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async set(key, value) {
    try {
      if (isWeb) globalThis.localStorage?.setItem(key, value);
      else await SecureStore.setItemAsync(key, value);
    } catch {
      // storage is best-effort; the user just logs in again next time
    }
  },
  async remove(key) {
    try {
      if (isWeb) globalThis.localStorage?.removeItem(key);
      else await SecureStore.deleteItemAsync(key);
    } catch {
      // ignore
    }
  },
};

export const SESSION_KEY = 'netro_shareholder_session';
