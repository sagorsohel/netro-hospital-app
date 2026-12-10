import { storage, SESSION_KEY } from '../lib/storage';
import { baseApi } from './api/baseApi';
import { loggedIn, loggedOut, sessionRestored } from './slices/authSlice';

const isValid = (s) => {
  if (!s?.token || !s?.user) return false;
  if (s.kind === 'pharmacy') return Boolean(s.pharmacy?.id);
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
  dispatch(sessionRestored(isValid(saved) ? saved : null));
};

export const saveLogin = (session) => async (dispatch) => {
  await storage.set(SESSION_KEY, JSON.stringify(session));
  dispatch(loggedIn(session));
};

/** keep the saved pharmacy login in step with the latest permissions */
export const saveSessionPatch = (patch) => async (_dispatch, getState) => {
  const { kind, token, user, pharmacy } = getState().auth;
  if (!token) return;
  await storage.set(
    SESSION_KEY,
    JSON.stringify({ kind, token, user: { ...user, ...(patch.user || {}) }, pharmacy: { ...pharmacy, ...(patch.pharmacy || {}) } })
  );
};

export const logout = () => async (dispatch) => {
  await storage.remove(SESSION_KEY);
  dispatch(loggedOut());
  dispatch(baseApi.util.resetApiState());
};
