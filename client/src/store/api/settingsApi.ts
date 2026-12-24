import type { ApiResponse, SettingsView, UpdateSettingsInput } from '@restaurant/shared';
import { apiSlice } from './apiSlice';

/**
 * Restaurant configuration (module 4). Tenant-scoped by the server: one
 * Restaurant row plus its RestaurantSettings.
 */
export const settingsApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getSettings: build.query<SettingsView, void>({
      query: () => ({ url: '/v1/settings', method: 'GET' }),
      transformResponse: (response: ApiResponse<SettingsView>) => response.data!,
      providesTags: ['Settings'],
    }),
    updateSettings: build.mutation<SettingsView, UpdateSettingsInput>({
      query: (body) => ({ url: '/v1/settings', method: 'PATCH', data: body }),
      transformResponse: (response: ApiResponse<SettingsView>) => response.data!,
      invalidatesTags: ['Settings', { type: 'Me' }],
    }),
    uploadRestaurantLogo: build.mutation<SettingsView, File>({
      query: (file) => ({
        url: '/v1/settings/logo',
        method: 'POST',
        data: file,
        headers: { 'Content-Type': file.type },
      }),
      transformResponse: (response: ApiResponse<SettingsView>) => response.data!,
      // The Settings page keeps its own logo preview so an upload does not
      // overwrite unsaved form fields. Only the session badge needs refreshing.
      invalidatesTags: [{ type: 'Me' }],
    }),
    removeRestaurantLogo: build.mutation<SettingsView, void>({
      query: () => ({ url: '/v1/settings/logo', method: 'DELETE' }),
      transformResponse: (response: ApiResponse<SettingsView>) => response.data!,
      invalidatesTags: [{ type: 'Me' }],
    }),
  }),
});

export const {
  useGetSettingsQuery,
  useUpdateSettingsMutation,
  useUploadRestaurantLogoMutation,
  useRemoveRestaurantLogoMutation,
} = settingsApi;
