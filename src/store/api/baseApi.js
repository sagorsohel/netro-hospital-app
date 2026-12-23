import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_URL } from '../../lib/config';
import { storage, SESSION_KEY } from '../../lib/storage';
import { loggedOut } from '../slices/authSlice';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  timeout: 15000,
  prepareHeaders: (headers, { getState }) => {
    const token = getState().auth.token;
    if (token) headers.set('authorization', `Bearer ${token}`);
    headers.set('accept', 'application/json');
    return headers;
  },
});

/** Turn any failure into one friendly message, and log out when the login has expired */
const baseQuery = async (args, api, extra) => {
  const result = await rawBaseQuery(args, api, extra);
  if (result.error) {
    const { status, data } = result.error;
    const isLoginCall = typeof args === 'object' && /(auth|rider-auth)\/(login|set-password|status|register)/.test(String(args.url));
    if (status === 401 && !isLoginCall) {
      await storage.remove(SESSION_KEY);
      api.dispatch(loggedOut());
    }
    let message = data?.message;
    if (status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR') {
      message = 'Cannot reach the Netro server. Check your internet connection and try again.';
    }
    result.error = { ...result.error, code: data?.code ?? data?.errors?.[0]?.code, message: message || 'Something went wrong. Please try again.' };
  }
  return result;
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Me', 'Shareholder', 'Hospital', 'PhMe', 'PhStock', 'PhSales', 'PhCustomers', 'PhSettings', 'PhOrders', 'CuMe', 'CuShop', 'CuOrders', 'CuReminders', 'CuPoints', 'RiderOrders', 'RiderCash'],
  endpoints: () => ({}),
});
