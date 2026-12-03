import { storage, SESSION_KEY } from '../lib/storage';
import { baseApi } from './api/baseApi';
import { loggedIn, loggedOut, sessionRestored } from './slices/authSlice';

/** Read the saved login (if any) when the app opens */
export const restoreSession = () => async (dispatch) => {
  const raw = await storage.get(SESSION_KEY);
  let saved = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  dispatch(sessionRestored(saved?.token && saved?.user?.role === 'shareholder' ? saved : null));
};

export const saveLogin = (session) => async (dispatch) => {
  await storage.set(SESSION_KEY, JSON.stringify(session));
  dispatch(loggedIn(session));
};

export const logout = () => async (dispatch) => {
  await storage.remove(SESSION_KEY);
  dispatch(loggedOut());
  dispatch(baseApi.util.resetApiState());
};
