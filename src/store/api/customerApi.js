import { baseApi } from './baseApi';

const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all'));

/**
 * Customer app (members and app sign-ups): login, sign-up, profile, shop of the main branch, orders and tracking.
 */
export const customerApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // POST /customer-auth/login { phone, password } -> { token, user }  (409 code PASSWORD_NOT_SET)
    customerLogin: builder.mutation({
      query: ({ phone, password }) => ({ url: '/customer-auth/login', method: 'POST', body: { phone: phone.trim(), password } }),
    }),
    // first time: phone + Member ID + new password -> { token, user }
    customerSetPassword: builder.mutation({
      query: ({ phone, memberCode, password }) => ({
        url: '/customer-auth/set-password',
        method: 'POST',
        body: { phone: phone.trim(), memberCode: memberCode.trim(), password },
      }),
    }),
    // new account from the app -> { token, user }  (409 code ACCOUNT_EXISTS / MEMBER_SET_PASSWORD)
    customerRegister: builder.mutation({
      query: ({ name, phone, password, address }) => ({
        url: '/customer-auth/register',
        method: 'POST',
        body: { name: name.trim(), phone: phone.trim(), password, address: address?.trim() || undefined },
      }),
    }),
    getCustomerMe: builder.query({
      query: () => '/customer-auth/me',
      transformResponse: (res) => res.data,
      providesTags: ['CuMe'],
    }),
    updateCustomerMe: builder.mutation({
      query: (body) => ({ url: '/customer-auth/me', method: 'PUT', body }),
      invalidatesTags: ['CuMe'],
    }),
    // profile photo: asset from the image picker / lib/prescription-upload.js preparePrescriptionFile
    uploadCustomerPhoto: builder.mutation({
      query: (a) => {
        const form = new FormData();
        form.append('file', a.file || { uri: a.uri, name: a.name || 'photo.jpg', type: a.type || 'image/jpeg' });
        return { url: '/customer-auth/photo', method: 'POST', body: form, timeout: 60000 };
      },
      invalidatesTags: ['CuMe'],
    }),
    removeCustomerPhoto: builder.mutation({
      query: () => ({ url: '/customer-auth/photo', method: 'DELETE' }),
      invalidatesTags: ['CuMe'],
    }),
    // -> { data: { isMember, points, worth, rule, history }, pagination }
    getMyPoints: builder.query({
      query: ({ page = 1 } = {}) => ({ url: '/shop/points', params: { page } }),
      providesTags: ['CuPoints'],
    }),
    customerChangePassword: builder.mutation({
      query: (body) => ({ url: '/customer-auth/change-password', method: 'POST', body }),
    }),

    // shop (main branch)
    getShopInfo: builder.query({
      query: () => '/shop/info',
      transformResponse: (res) => res.data,
      providesTags: ['CuShop'],
    }),

    // delivery: charge for a map location -> { deliverable, charge, distanceKm, mode, message }
    getDeliveryQuote: builder.mutation({
      query: ({ lat, lng }) => ({ url: '/shop/delivery-quote', method: 'POST', body: { lat, lng } }),
      transformResponse: (res) => res.data,
    }),
    // map search + address for a pin (OpenStreetMap now, Google once the server has a key)
    geoSearch: builder.query({
      query: (q) => ({ url: '/shop/geo/search', params: { q } }),
      transformResponse: (res) => res.data,
    }),
    geoReverse: builder.query({
      query: ({ lat, lng }) => ({ url: '/shop/geo/reverse', params: { lat, lng } }),
      transformResponse: (res) => res.data,
    }),

    // orders
    // prescription / medicine-list order: { prescriptionFiles: [publicId], requestedItems: [{ name, quantity, unit }],
    //   fulfillment, deliveryAddress?, lat?, lng?, note? }  (an old cart body gets 400 code APP_UPDATE_REQUIRED)
    placeOrder: builder.mutation({
      query: (body) => ({ url: '/shop/orders', method: 'POST', body }),
      invalidatesTags: ['CuOrders', 'CuShop'],
    }),
    getMyOrders: builder.query({
      query: (params) => ({ url: '/shop/orders', params: clean({ limit: 30, ...params }) }),
      providesTags: ['CuOrders'],
    }),
    getMyOrder: builder.query({
      query: (id) => `/shop/orders/${id}`,
      transformResponse: (res) => res.data,
      providesTags: (r, e, id) => [{ type: 'CuOrders', id }, 'CuOrders'],
    }),
    // the customer agrees to the price the pharmacy set ("দাম ঠিক আছে") -> order confirmed
    approveMyOrder: builder.mutation({
      // usePoints: points a member uses on this bill (whole steps, see order.pointsOffer)
      query: ({ id, usePoints = 0 }) => ({ url: `/shop/orders/${id}/approve`, method: 'POST', body: usePoints ? { usePoints } : {} }),
      invalidatesTags: ['CuOrders', 'CuMe', 'CuPoints'],
    }),
    // the same medicines again: makes a new order, the pharmacy sets today's price
    reorderMyOrder: builder.mutation({
      query: (id) => ({ url: `/shop/orders/${id}/reorder`, method: 'POST' }),
      invalidatesTags: ['CuOrders', 'CuShop'],
    }),
    cancelMyOrder: builder.mutation({
      query: ({ id, reason }) => ({ url: `/shop/orders/${id}/cancel`, method: 'POST', body: { reason } }),
      invalidatesTags: ['CuOrders', 'CuMe', 'CuPoints'],
    }),
    // medicine reminders set by the main branch -> { version, today, pharmacy, reminders }
    getMyReminders: builder.query({
      query: () => '/shop/reminders',
      transformResponse: (res) => res.data,
      providesTags: ['CuReminders'],
    }),
    // the customer's own medicine times; on one from the pharmacy only times, pause and pieces can change
    addMyReminder: builder.mutation({
      query: (body) => ({ url: '/shop/reminders', method: 'POST', body }),
      invalidatesTags: ['CuReminders'],
    }),
    updateMyReminder: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/shop/reminders/${id}`, method: 'PUT', body }),
      invalidatesTags: ['CuReminders'],
    }),
    deleteMyReminder: builder.mutation({
      query: (id) => ({ url: `/shop/reminders/${id}`, method: 'DELETE' }),
      invalidatesTags: ['CuReminders'],
    }),
    // prescription photo / PDF (private) -> { publicId, kind, previewUrl }
    // (the order screen uploads with lib/prescription-upload.js to show progress; this one is kept for simple use)
    uploadPrescription: builder.mutation({
      // asset from expo-image-picker / expo-document-picker
      query: (a) => {
        const form = new FormData();
        form.append('file', a.file || { uri: a.uri, name: a.fileName || a.name || 'prescription.jpg', type: a.mimeType || 'image/jpeg' });
        return { url: '/shop/prescription', method: 'POST', body: form, timeout: 60000 };
      },
      transformResponse: (res) => res.data,
    }),
  }),
  overrideExisting: true,
});

export const {
  useCustomerLoginMutation,
  useCustomerSetPasswordMutation,
  useCustomerRegisterMutation,
  useGetCustomerMeQuery,
  useUpdateCustomerMeMutation,
  useUploadCustomerPhotoMutation,
  useRemoveCustomerPhotoMutation,
  useGetMyPointsQuery,
  useCustomerChangePasswordMutation,
  useGetShopInfoQuery,
  usePlaceOrderMutation,
  useGetMyOrdersQuery,
  useGetMyOrderQuery,
  useApproveMyOrderMutation,
  useReorderMyOrderMutation,
  useCancelMyOrderMutation,
  useUploadPrescriptionMutation,
  useGetMyRemindersQuery,
  useAddMyReminderMutation,
  useUpdateMyReminderMutation,
  useDeleteMyReminderMutation,
  useGetDeliveryQuoteMutation,
  useLazyGeoSearchQuery,
  useLazyGeoReverseQuery,
} = customerApi;
