import { baseApi } from './baseApi';

/** Delivery rider API (phone + password created by the pharmacy owner / manager) */
export const riderApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    riderLogin: builder.mutation({
      query: ({ phone, password }) => ({
        url: '/rider-auth/login',
        method: 'POST',
        body: { phone: String(phone || '').trim(), password },
      }),
      transformResponse: (res) => res?.data,
    }),
    riderChangePassword: builder.mutation({
      query: (body) => ({ url: '/rider-auth/change-password', method: 'POST', body }),
    }),
    getRiderOrders: builder.query({
      query: ({ tab = 'mine', page = 1 } = {}) => ({ url: '/rider/orders', params: { tab, page, limit: 30 } }),
      providesTags: ['RiderOrders'],
    }),
    getRiderOrder: builder.query({
      query: (id) => `/rider/orders/${id}`,
      transformResponse: (res) => res?.data,
      providesTags: ['RiderOrders'],
    }),
    riderAccept: builder.mutation({
      query: (id) => ({ url: `/rider/orders/${id}/accept`, method: 'POST' }),
      invalidatesTags: ['RiderOrders'],
    }),
    riderRelease: builder.mutation({
      query: ({ id, reason }) => ({ url: `/rider/orders/${id}/release`, method: 'POST', body: { reason } }),
      invalidatesTags: ['RiderOrders'],
    }),
    riderPickup: builder.mutation({
      query: (id) => ({ url: `/rider/orders/${id}/pickup`, method: 'POST' }),
      invalidatesTags: ['RiderOrders'],
    }),
    riderDeliver: builder.mutation({
      query: ({ id, otp }) => ({ url: `/rider/orders/${id}/deliver`, method: 'POST', body: { otp } }),
      invalidatesTags: ['RiderOrders', 'RiderCash'],
    }),
    getRiderCash: builder.query({
      query: () => '/rider/cash',
      transformResponse: (res) => res?.data,
      providesTags: ['RiderCash'],
    }),
    riderHandover: builder.mutation({
      query: ({ note } = {}) => ({ url: '/rider/cash/handover', method: 'POST', body: { note } }),
      invalidatesTags: ['RiderCash', 'RiderOrders'],
    }),
  }),
  overrideExisting: false,
});

export const {
  useRiderLoginMutation,
  useRiderChangePasswordMutation,
  useGetRiderOrdersQuery,
  useGetRiderOrderQuery,
  useRiderAcceptMutation,
  useRiderReleaseMutation,
  useRiderPickupMutation,
  useRiderDeliverMutation,
  useGetRiderCashQuery,
  useRiderHandoverMutation,
} = riderApi;
