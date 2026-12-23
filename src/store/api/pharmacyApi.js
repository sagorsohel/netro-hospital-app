import { baseApi } from './baseApi';

// drop empty filters so the URL stays clean
const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all'));

/**
 * Pharmacy side of the app: the same backend the pharmacy website uses
 * (the token decides which pharmacy, and what this person may do).
 */
export const pharmacyApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // POST /pharmacy-auth/login { phone, password, pharmacyId? } -> { token, user, pharmacy }
    pharmacyLogin: builder.mutation({
      query: ({ phone, password, pharmacyId }) => ({
        url: '/pharmacy-auth/login',
        method: 'POST',
        body: { phone: phone.trim(), password, ...(pharmacyId ? { pharmacyId: Number(pharmacyId) } : {}) },
      }),
    }),

    // who am I + my pharmacy (fresh permissions)
    getPharmacyMe: builder.query({
      query: () => '/pharmacy-auth/me',
      transformResponse: (res) => res.data,
      providesTags: ['PhMe'],
    }),

    pharmacyChangePassword: builder.mutation({
      query: (body) => ({ url: '/pharmacy-auth/change-password', method: 'POST', body }),
    }),

    // totals, today, stock health, recent sales
    getPharmacyOverview: builder.query({
      query: () => ({ url: '/pharmacy-reports/overview', params: { tzOffset: new Date().getTimezoneOffset() } }),
      transformResponse: (res) => res.data,
      providesTags: ['PhSales', 'PhStock'],
    }),

    // GET /medicines?search&expiry&page&limit -> { data, pagination, expiryCounts }
    getPharmacyMedicines: builder.query({
      query: ({ page = 1, limit = 30, ...filters } = {}) => ({ url: '/medicines', params: { page, limit, ...clean(filters) } }),
      serializeQueryArgs: ({ endpointName, queryArgs }) => {
        const { page, ...rest } = queryArgs || {};
        return `${endpointName}(${JSON.stringify(clean(rest))})`;
      },
      merge: (cache, incoming, { arg }) => {
        if (!arg?.page || arg.page === 1) return incoming;
        const seen = new Set(cache.data.map((x) => x.id));
        cache.data.push(...incoming.data.filter((x) => !seen.has(x.id)));
        cache.pagination = incoming.pagination;
        cache.expiryCounts = incoming.expiryCounts;
        return undefined;
      },
      forceRefetch: ({ currentArg, previousArg }) => JSON.stringify(currentArg) !== JSON.stringify(previousArg),
      providesTags: ['PhStock'],
    }),

    // quick search for the POS (no paging merge)
    searchPharmacyMedicines: builder.query({
      query: (search) => ({ url: '/medicines', params: { search, limit: 15 } }),
      transformResponse: (res) => res.data || [],
      providesTags: ['PhStock'],
    }),

    addPharmacyMedicine: builder.mutation({
      query: (body) => ({ url: '/medicines', method: 'POST', body }),
      invalidatesTags: ['PhStock'],
    }),

    // ---- Product Settings lists (what the Add Medicine dropdowns show)
    getPackingSystems: builder.query({
      query: () => ({ url: '/pharmacy-packaging-presets', params: { limit: 50 } }),
      transformResponse: (res) => res.data || [],
      providesTags: ['PhSettings'],
    }),
    getCatalogList: builder.query({
      // kind: categories | generics | racks | dosage-rules
      query: ({ kind, limit = 300 }) => ({ url: `/pharmacy-${kind}`, params: { isActive: true, limit } }),
      transformResponse: (res) => res.data || [],
      providesTags: (r, e, { kind }) => [{ type: 'PhSettings', id: kind }],
    }),
    addCatalogItem: builder.mutation({
      query: ({ kind, body }) => ({ url: `/pharmacy-${kind}`, method: 'POST', body }),
      invalidatesTags: (r, e, { kind }) => [{ type: 'PhSettings', id: kind }],
    }),
    // next free 13-digit SKU / barcode
    getNextSku: builder.query({
      query: () => '/medicines/sku/next',
      transformResponse: (res) => res.data?.sku || '',
      keepUnusedDataFor: 0,
    }),
    // product photo / documents -> public storage link (R2)
    uploadPharmacyFile: builder.mutation({
      query: ({ file, kind }) => {
        const body = new FormData();
        body.append('kind', kind);
        body.append('file', file);
        return { url: '/pharmacy-uploads', method: 'POST', body, timeout: 90000 };
      },
    }),

    getPharmacySuppliers: builder.query({
      query: () => ({ url: '/pharmacy-suppliers', params: { limit: 100, isActive: true } }),
      transformResponse: (res) => res.data || [],
    }),

    // patients of this pharmacy (search by phone / name / ID)
    findPharmacyPatients: builder.query({
      query: (search) => ({ url: '/pharmacy-customers', params: { search, limit: 6 } }),
      transformResponse: (res) => res.data || [],
      providesTags: ['PhCustomers'],
    }),

    // creates a patient, or gives back the one that already has this phone number
    addPharmacyPatient: builder.mutation({
      query: (body) => ({ url: '/pharmacy-customers', method: 'POST', body }),
      invalidatesTags: ['PhCustomers'],
    }),

    // staff who can be chosen as the seller at the POS
    getPharmacySellers: builder.query({
      query: () => '/pharmacy-sellers',
      transformResponse: (res) => res.data || [],
    }),

    // GET /pharmacy-invoices?search&status&page
    getPharmacySales: builder.query({
      query: ({ page = 1, ...filters } = {}) => ({ url: '/pharmacy-invoices', params: { page, limit: 20, ...clean(filters) } }),
      serializeQueryArgs: ({ endpointName, queryArgs }) => {
        const { page, ...rest } = queryArgs || {};
        return `${endpointName}(${JSON.stringify(clean(rest))})`;
      },
      merge: (cache, incoming, { arg }) => {
        if (!arg?.page || arg.page === 1) return incoming;
        const seen = new Set(cache.data.map((x) => x.id));
        cache.data.push(...incoming.data.filter((x) => !seen.has(x.id)));
        cache.pagination = incoming.pagination;
        return undefined;
      },
      forceRefetch: ({ currentArg, previousArg }) => JSON.stringify(currentArg) !== JSON.stringify(previousArg),
      providesTags: ['PhSales'],
    }),

    getPharmacySale: builder.query({
      query: (id) => `/pharmacy-invoices/${id}`,
      transformResponse: (res) => res.data,
      providesTags: ['PhSales'],
    }),

    // member discount and points for a bill, worked out by the server
    quoteMembership: builder.query({
      query: (body) => ({ url: '/membership/quote', method: 'POST', body }),
      transformResponse: (res) => res.data,
      providesTags: ['PhCustomers'],
      keepUnusedDataFor: 0,
    }),

    createPharmacySale: builder.mutation({
      query: (body) => ({ url: '/pharmacy-invoices', method: 'POST', body }),
      invalidatesTags: ['PhSales', 'PhStock', 'PhCustomers'],
    }),

    // online orders from the customer app (main branch)
    getOnlineOrderSummary: builder.query({
      query: () => '/online-orders/summary',
      transformResponse: (res) => res.data,
      providesTags: ['PhOrders'],
    }),
    getOnlineOrders: builder.query({
      query: (params) => ({ url: '/online-orders', params: { limit: 50, ...params } }),
      providesTags: ['PhOrders'],
    }),
    getOnlineOrder: builder.query({
      query: (id) => `/online-orders/${id}`,
      transformResponse: (res) => res.data,
      providesTags: ['PhOrders'],
    }),
    updateOnlineOrderStatus: builder.mutation({
      query: ({ id, status, reason, usePoints }) => ({ url: `/online-orders/${id}/status`, method: 'PATCH', body: { status, reason, usePoints } }),
      invalidatesTags: ['PhOrders', 'PhStock', 'PhSales'],
    }),
    // prescription orders: "I'm working on it" (10 min; 409 when someone else has it, force takes over)
    claimOnlineOrder: builder.mutation({
      query: ({ id, force }) => ({ url: `/online-orders/${id}/claim`, method: 'POST', body: { force: Boolean(force) } }),
      invalidatesTags: ['PhOrders'],
    }),
    releaseOnlineOrderClaim: builder.mutation({
      query: (id) => ({ url: `/online-orders/${id}/claim`, method: 'DELETE' }),
      invalidatesTags: ['PhOrders'],
    }),
    // the bill: lines [{ medicineId, unitType, quantity } | { custom, name, quantity, unitLabel, unitPrice, costPrice } | { unavailable, name, quantity, note }]
    updateOnlineOrderItems: builder.mutation({
      query: ({ id, lines, force }) => ({ url: `/online-orders/${id}/items`, method: 'PUT', body: { lines, force } }),
      invalidatesTags: ['PhOrders'],
    }),
    // a phone call to the customer: outcome confirmed | no_answer | call_later | rejected
    logOnlineOrderCall: builder.mutation({
      query: ({ id, outcome, note, usePoints }) => ({ url: `/online-orders/${id}/call`, method: 'POST', body: { outcome, note, usePoints } }),
      invalidatesTags: ['PhOrders', 'PhStock'],
    }),
    // in-stock medicines with prices, for the bill
    searchOrderMedicines: builder.query({
      query: (q) => ({ url: '/online-orders/medicine-search', params: { q } }),
      transformResponse: (res) => res.data || [],
    }),
    // active delivery riders of this pharmacy (for assigning an order in the app)
    getOrderRiders: builder.query({
      query: () => ({ url: '/online-orders/riders', params: { active: 1 } }),
      transformResponse: (res) => res.data || [],
      providesTags: ['PhOrders'],
    }),
    assignOrderRider: builder.mutation({
      query: ({ id, riderId }) => ({ url: `/online-orders/${id}/rider`, method: 'PUT', body: { riderId } }),
      invalidatesTags: ['PhOrders'],
    }),
  }),
  overrideExisting: true,
});

export const {
  usePharmacyLoginMutation,
  useGetPharmacyMeQuery,
  usePharmacyChangePasswordMutation,
  useGetPharmacyOverviewQuery,
  useGetPharmacyMedicinesQuery,
  useSearchPharmacyMedicinesQuery,
  useAddPharmacyMedicineMutation,
  useGetPharmacySuppliersQuery,
  useGetPackingSystemsQuery,
  useGetCatalogListQuery,
  useAddCatalogItemMutation,
  useGetNextSkuQuery,
  useUploadPharmacyFileMutation,
  useFindPharmacyPatientsQuery,
  useAddPharmacyPatientMutation,
  useQuoteMembershipQuery,
  useCreatePharmacySaleMutation,
  useGetPharmacySellersQuery,
  useGetPharmacySalesQuery,
  useGetPharmacySaleQuery,
  useGetOnlineOrderSummaryQuery,
  useGetOnlineOrdersQuery,
  useGetOnlineOrderQuery,
  useUpdateOnlineOrderStatusMutation,
  useClaimOnlineOrderMutation,
  useReleaseOnlineOrderClaimMutation,
  useUpdateOnlineOrderItemsMutation,
  useLogOnlineOrderCallMutation,
  useLazySearchOrderMedicinesQuery,
  useGetOrderRidersQuery,
  useAssignOrderRiderMutation,
} = pharmacyApi;
