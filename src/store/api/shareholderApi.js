import { baseApi } from './baseApi';

// drop empty filters so the URL stays clean
const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all'));

/** "Load more" lists: page 1 replaces the list, later pages are added to it */
const pagedList = (url) => ({
  query: ({ page = 1, ...filters } = {}) => ({ url, params: { page, limit: 20, ...clean(filters) } }),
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
});

export const shareholderApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // POST /auth/login -> { token, user }
    login: builder.mutation({
      query: ({ email, password }) => ({
        url: '/auth/login',
        method: 'POST',
        body: { email: email.trim().toLowerCase(), password },
      }),
    }),

    // The shareholder's own record: profile, shares, payouts (GET /shareholders/me)
    getMyShareholder: builder.query({
      query: () => '/shareholders/me',
      transformResponse: (res) => res.data,
      providesTags: ['Shareholder'],
    }),

    // Hospital transparency figures shareholders are allowed to see
    getExpenseStats: builder.query({
      query: () => '/expenses/stats',
      transformResponse: (res) => res.stats,
      providesTags: ['Hospital'],
    }),
    getEquipmentStats: builder.query({
      query: () => '/equipment/stats',
      transformResponse: (res) => res.stats,
      providesTags: ['Hospital'],
    }),

    // doctors, departments, staff, beds, equipment value by department, expense categories
    getHospitalOverview: builder.query({
      query: () => '/shareholders/me/hospital',
      transformResponse: (res) => res.data,
      providesTags: ['Hospital'],
    }),

    // GET /expenses?search&category&startDate&endDate&page  -> { data, pagination: { total, totalAmount } }
    getExpenses: builder.query({ ...pagedList('/expenses'), providesTags: ['Hospital'] }),

    // GET /equipment?search&department&status&category&page
    getEquipmentList: builder.query({ ...pagedList('/equipment'), providesTags: ['Hospital'] }),

    changePassword: builder.mutation({
      query: (body) => ({ url: '/auth/change-password', method: 'POST', body }),
    }),
  }),
  overrideExisting: true,
});

export const {
  useLoginMutation,
  useGetMyShareholderQuery,
  useGetExpenseStatsQuery,
  useGetEquipmentStatsQuery,
  useChangePasswordMutation,
  useGetHospitalOverviewQuery,
  useGetExpensesQuery,
  useGetEquipmentListQuery,
} = shareholderApi;
