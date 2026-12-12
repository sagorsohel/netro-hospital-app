import { storage, SESSION_KEY } from '../lib/storage';
import { baseApi } from './api/baseApi';
import { loggedIn, loggedOut, sessionRestored } from './slices/authSlice';
import { cartCleared } from './slices/cartSlice';
import { registerPush, unregisterPush } from '../lib/push';
import { clearMedicineAlarms } from '../lib/reminders';

const isValid = (s) => {
  if (!s?.token || !s?.user) return false;
  if (s.kind === 'pharmacy') return Boolean(s.pharmacy?.id);
  if (s.kind === 'customer') return s.user.role === 'customer';
  // shareholder logins saved before pharmacy login existed have no `kind`
  return s.user.role === 'shareholder';
};

/** Read the saved login (if any) when the app opens */
export const restoreSession = () => async (dispatch) => {
  const raw = await storage.get(SESSION_KEY);
  let saved = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const ok = isValid(saved);
  dispatch(sessionRestored(ok ? saved : null));
  // keep this phone's push token fresh (customers and pharmacy team only)
  if (ok && saved.kind !== 'shareholder') registerPush(saved.token);
};

export const saveLogin = (session) => async (dispatch) => {
  await storage.set(SESSION_KEY, JSON.stringify(session));
  dispatch(loggedIn(session));
  if (session.kind !== 'shareholder') registerPush(session.token);
};

/** keep the saved pharmacy login in step with the latest permissions */
/** keep the saved customer login in step with profile edits */
export const saveCustomerPatch = (user) => async (_dispatch, getState) => {
  const { kind, token } = getState().auth;
  if (!token || kind !== 'customer') return;
  await storage.set(SESSION_KEY, JSON.stringify({ kind, token, user: { ...getState().auth.user, ...user } }));
};

export const saveSessionPatch = (patch) => async (_dispatch, getState) => {
  const { kind, token, user, pharmacy } = getState().auth;
  if (!token) return;
  await storage.set(
    SESSION_KEY,
    JSON.stringify({ kind, token, user: { ...user, ...(patch.user || {}) }, pharmacy: { ...pharmacy, ...(patch.pharmacy || {}) } })
  );
};

export const logout = () => async (dispatch, getState) => {
  const { kind, token } = getState().auth;
  if (kind !== 'shareholder') await unregisterPush(token);
  if (kind === 'customer') await clearMedicineAlarms();
  await storage.remove(SESSION_KEY);
  dispatch(cartCleared());
  dispatch(loggedOut());
  dispatch(baseApi.util.resetApiState());
};
