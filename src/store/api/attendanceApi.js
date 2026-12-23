import { baseApi } from './baseApi';

/**
 * Staff attendance (pharmacy staff check in / out on the pharmacy Wi-Fi).
 * Staff: today + history. Owner/manager: settings, Wi-Fi, phones, today's list.
 */
const api = baseApi.enhanceEndpoints({ addTagTypes: ['AttMe', 'AttAdmin'] });

export const attendanceApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getMyAttendanceToday: builder.query({
      query: (deviceId) => ({ url: '/pharmacy-attendance/me/today', params: deviceId ? { deviceId } : undefined }),
      transformResponse: (res) => res.data,
      providesTags: ['AttMe'],
    }),
    getMyAttendanceHistory: builder.query({
      query: (month) => ({ url: '/pharmacy-attendance/me/history', params: month ? { month } : undefined }),
      transformResponse: (res) => res.data,
      providesTags: ['AttMe'],
    }),
    checkIn: builder.mutation({
      query: (body) => ({ url: '/pharmacy-attendance/check-in', method: 'POST', body }),
      invalidatesTags: ['AttMe', 'AttAdmin'],
    }),
    checkOut: builder.mutation({
      query: (body) => ({ url: '/pharmacy-attendance/check-out', method: 'POST', body }),
      invalidatesTags: ['AttMe', 'AttAdmin'],
    }),

    // owner / manager
    getAttendanceSettings: builder.query({
      query: () => '/pharmacy-attendance/settings',
      transformResponse: (res) => res.data,
      providesTags: ['AttAdmin'],
    }),
    updateAttendanceSettings: builder.mutation({
      query: (body) => ({ url: '/pharmacy-attendance/settings', method: 'PUT', body }),
      invalidatesTags: ['AttAdmin', 'AttMe'],
    }),
    setAttendanceLocation: builder.mutation({
      query: (body) => ({ url: '/pharmacy-attendance/settings/location', method: 'PUT', body }),
      invalidatesTags: ['AttAdmin', 'AttMe'],
    }),
    addAttendanceWifi: builder.mutation({
      query: (body) => ({ url: '/pharmacy-attendance/wifi', method: 'POST', body }),
      invalidatesTags: ['AttAdmin', 'AttMe'],
    }),
    removeAttendanceWifi: builder.mutation({
      query: (id) => ({ url: `/pharmacy-attendance/wifi/${id}`, method: 'DELETE' }),
      invalidatesTags: ['AttAdmin', 'AttMe'],
    }),
    getAttendanceDevices: builder.query({
      query: (status) => ({ url: '/pharmacy-attendance/devices', params: status ? { status } : undefined }),
      transformResponse: (res) => res.data,
      providesTags: ['AttAdmin'],
    }),
    decideAttendanceDevice: builder.mutation({
      query: ({ id, status }) => ({ url: `/pharmacy-attendance/devices/${id}`, method: 'PATCH', body: { status } }),
      invalidatesTags: ['AttAdmin'],
    }),
    getAttendanceDaily: builder.query({
      query: (date) => ({ url: '/pharmacy-attendance/daily', params: date ? { date } : undefined }),
      transformResponse: (res) => res.data,
      providesTags: ['AttAdmin'],
    }),
  }),
});

export const {
  useGetMyAttendanceTodayQuery,
  useGetMyAttendanceHistoryQuery,
  useCheckInMutation,
  useCheckOutMutation,
  useGetAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
  useSetAttendanceLocationMutation,
  useAddAttendanceWifiMutation,
  useRemoveAttendanceWifiMutation,
  useGetAttendanceDevicesQuery,
  useDecideAttendanceDeviceMutation,
  useGetAttendanceDailyQuery,
} = attendanceApi;
