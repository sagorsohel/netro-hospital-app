/**
 * Where the Netro backend runs.
 * Default: the live server, https://backend.netropharmacy.com.
 * To test against a backend on your own computer instead, create a .env file with
 *   EXPO_PUBLIC_API_URL=http://<your-computer-ip>:5001/api/v1
 * and restart `npx expo start`.
 */
const LIVE_API_URL = 'https://backend.netropharmacy.com/api/v1';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || LIVE_API_URL).replace(/\/+$/, '');

/** Full address for an uploaded file: storage (R2 / Cloudinary) and data URLs as they are, "/uploads/x.jpg" on the backend server */
export const fileUrl = (u) => {
  if (!u || typeof u !== 'string') return null;
  if (/^(https?:|data:|file:|blob:)/i.test(u)) return u;
  const origin = API_URL.replace(/\/api(\/v\d+)?$/, '');
  return `${origin}${u.startsWith('/') ? '' : '/'}${u}`;
};

export const isPdf = (u) => /\.pdf($|\?)/i.test(String(u || '')) || /^data:application\/pdf/i.test(String(u || ''));
