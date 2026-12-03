import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Where the Netro backend runs.
 * 1. EXPO_PUBLIC_API_URL in a .env file wins (e.g. https://api.netro.com/api/v1).
 * 2. In development, use the same computer that runs `npx expo start` (port 5001),
 *    so a phone on the same Wi-Fi reaches the backend without any setup.
 */
const guessApiUrl = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `http://${window.location.hostname || 'localhost'}:5001/api/v1`;
  }
  const host = (Constants.expoConfig?.hostUri || '').split(':')[0];
  if (host) return `http://${host}:5001/api/v1`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:5001/api/v1' : 'http://localhost:5001/api/v1';
};

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || guessApiUrl()).replace(/\/+$/, '');

/** Full address for an uploaded file: Cloudinary/data URLs as they are, "/uploads/x.jpg" on the backend server */
export const fileUrl = (u) => {
  if (!u || typeof u !== 'string') return null;
  if (/^(https?:|data:|file:|blob:)/i.test(u)) return u;
  const origin = API_URL.replace(/\/api(\/v\d+)?$/, '');
  return `${origin}${u.startsWith('/') ? '' : '/'}${u}`;
};

export const isPdf = (u) => /\.pdf($|\?)/i.test(String(u || '')) || /^data:application\/pdf/i.test(String(u || ''));
