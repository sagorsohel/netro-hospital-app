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

    getPharmacySuppliers: builder.query({
      query: () => ({ url: '/pharmacy-suppliers', params: { limit: 100 } }),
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

    createPharmacySale: builder.mutation({
      query: (body) => ({ url: '/pharmacy-invoices', method: 'POST', body }),
      invalidatesTags: ['PhSales', 'PhStock', 'PhCustomers'],
    }),
  }),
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
  useFindPharmacyPatientsQuery,
  useAddPharmacyPatientMutation,
  useCreatePharmacySaleMutation,
} = pharmacyApi;
