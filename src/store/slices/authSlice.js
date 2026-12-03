import { createSlice } from '@reduxjs/toolkit';

/**
 * Shareholder login state.
 * status: 'restoring' (reading the saved login on app start) -> 'ready'
 */
const initialState = {
  token: null,
  user: null,
  status: 'restoring',
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionRestored(state, action) {
      state.token = action.payload?.token || null;
      state.user = action.payload?.user || null;
      state.status = 'ready';
    },
    loggedIn(state, action) {
      state.token = action.payload.token;
      state.user = action.payload.user;
      state.status = 'ready';
    },
    loggedOut(state) {
      state.token = null;
      state.user = null;
      state.status = 'ready';
    },
  },
});

export const { sessionRestored, loggedIn, loggedOut } = authSlice.actions;

export const selectIsLoggedIn = (state) => Boolean(state.auth.token && state.auth.user);

export default authSlice.reducer;
