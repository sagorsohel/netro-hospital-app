import { createSlice } from '@reduxjs/toolkit';

/**
 * Login state for both kinds of users of the app:
 *  - kind 'shareholder': hospital shareholder (email login)
 *  - kind 'pharmacy':    pharmacy owner / manager / staff (phone login), with their pharmacy
 *  - kind 'customer':    app member (phone login), membership given by a pharmacy
 *  - kind 'rider':       delivery rider (phone + password login made by the pharmacy)
 * status: 'restoring' (reading the saved login on app start) -> 'ready'
 */
const initialState = {
  kind: null,
  token: null,
  user: null,
  pharmacy: null,
  status: 'restoring',
};

const apply = (state, s) => {
  state.kind = s?.kind || (s?.user?.role === 'shareholder' ? 'shareholder' : null);
  state.token = s?.token || null;
  state.user = s?.user || null;
  state.pharmacy = s?.pharmacy || null;
  state.status = 'ready';
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionRestored(state, action) {
      apply(state, action.payload);
    },
    loggedIn(state, action) {
      apply(state, action.payload);
    },
    /** pharmacy owner may change a staff member's pages at any time */
    customerProfileUpdated(state, action) {
      if (action.payload) state.user = { ...state.user, ...action.payload };
    },
    pharmacyProfileUpdated(state, action) {
      if (action.payload?.user) state.user = { ...state.user, ...action.payload.user };
      if (action.payload?.pharmacy) state.pharmacy = { ...state.pharmacy, ...action.payload.pharmacy };
    },
    loggedOut(state) {
      apply(state, null);
    },
  },
});

export const { sessionRestored, loggedIn, loggedOut, pharmacyProfileUpdated, customerProfileUpdated } = authSlice.actions;

export const selectIsLoggedIn = (state) => Boolean(state.auth.token && state.auth.user);
export const selectIsShareholder = (state) => selectIsLoggedIn(state) && state.auth.kind === 'shareholder';
export const selectIsPharmacy = (state) => selectIsLoggedIn(state) && state.auth.kind === 'pharmacy';
export const selectIsCustomer = (state) => selectIsLoggedIn(state) && state.auth.kind === 'customer';
export const selectIsRider = (state) => selectIsLoggedIn(state) && state.auth.kind === 'rider';

export default authSlice.reducer;
