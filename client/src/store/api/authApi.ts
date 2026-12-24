import type {
  ApiResponse,
  AuthSessionData,
  AuthUser,
  ChangePasswordInput,
  EmailChangeDispatch,
  EmailChangeVerification,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  ResendEmailChangeOtpInput,
  StartEmailChangeInput,
  UpdatePreferencesInput,
  UpdateProfileInput,
  VerifyEmailChangeInput,
} from '@restaurant/shared';
import { apiSlice } from './apiSlice';
import { disconnectSocket } from '@/services/socket';

interface MessageData {
  message: string;
}

/**
 * Authentication endpoints (module 3). Session persistence is handled entirely
 * by HTTP-only cookies, so no tokens are ever stored on the client.
 */
export const authApi = apiSlice.injectEndpoints({
  endpoints: (build) => ({
    getMe: build.query<AuthUser, void>({
      query: () => ({ url: '/v1/auth/me', method: 'GET' }),
      transformResponse: (response: ApiResponse<AuthSessionData>) => response.data!.user,
      providesTags: [{ type: 'Me' }],
    }),
    login: build.mutation<AuthUser, LoginInput>({
      query: (body) => ({ url: '/v1/auth/login', method: 'POST', data: body }),
      transformResponse: (response: ApiResponse<AuthSessionData>) => response.data!.user,
      invalidatesTags: [{ type: 'Me' }],
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: '/v1/auth/logout', method: 'POST' }),
      onQueryStarted: async (_arg, { dispatch, queryFulfilled }) => {
        try {
          await queryFulfilled;
        } catch {
          // Server already cleared the cookies; still drop cached data below.
        }
        // Drop the realtime connection along with the stale session so the
        // next login starts from a clean socket (module 8).
        disconnectSocket();
        // Wipe every cached query (notably the stale `me` user) so guards no
        // longer see a signed-in user and redirect to /login immediately.
        dispatch(apiSlice.util.resetApiState());
      },
    }),
    updateProfile: build.mutation<AuthUser, UpdateProfileInput>({
      query: (body) => ({ url: '/v1/auth/me', method: 'PATCH', data: body }),
      transformResponse: (response: ApiResponse<AuthSessionData>) => response.data!.user,
      invalidatesTags: [{ type: 'Me' }],
    }),
    updatePreferences: build.mutation<AuthUser, UpdatePreferencesInput>({
      query: (body) => ({ url: '/v1/auth/me/preferences', method: 'PATCH', data: body }),
      transformResponse: (response: ApiResponse<AuthSessionData>) => response.data!.user,
      invalidatesTags: [{ type: 'Me' }],
    }),
    uploadAvatar: build.mutation<AuthUser, File>({
      query: (file) => ({
        url: '/v1/auth/me/avatar',
        method: 'POST',
        data: file,
        headers: { 'Content-Type': file.type },
      }),
      transformResponse: (response: ApiResponse<AuthSessionData>) => response.data!.user,
      invalidatesTags: [{ type: 'Me' }],
    }),
    startEmailChange: build.mutation<EmailChangeDispatch, StartEmailChangeInput>({
      query: (body) => ({ url: '/v1/auth/email-change/request', method: 'POST', data: body }),
      transformResponse: (response: ApiResponse<EmailChangeDispatch>) => response.data!,
    }),
    verifyEmailChange: build.mutation<EmailChangeVerification, VerifyEmailChangeInput>({
      query: (body) => ({ url: '/v1/auth/email-change/verify', method: 'POST', data: body }),
      transformResponse: (response: ApiResponse<EmailChangeVerification>) => response.data!,
      invalidatesTags: [{ type: 'Me' }],
    }),
    resendEmailChangeOtp: build.mutation<EmailChangeDispatch, ResendEmailChangeOtpInput>({
      query: (body) => ({ url: '/v1/auth/email-change/resend', method: 'POST', data: body }),
      transformResponse: (response: ApiResponse<EmailChangeDispatch>) => response.data!,
    }),
    changePassword: build.mutation<MessageData, ChangePasswordInput>({
      query: (body) => ({ url: '/v1/auth/change-password', method: 'POST', data: body }),
      transformResponse: (response: ApiResponse<never>) => ({
        message: response.message ?? 'Password changed',
      }),
    }),
    forgotPassword: build.mutation<MessageData, ForgotPasswordInput>({
      query: (body) => ({ url: '/v1/auth/forgot-password', method: 'POST', data: body }),
      transformResponse: (response: ApiResponse<never>) => ({
        message: response.message ?? 'Reset link sent',
      }),
    }),
    resetPassword: build.mutation<MessageData, ResetPasswordInput>({
      query: (body) => ({ url: '/v1/auth/reset-password', method: 'POST', data: body }),
      transformResponse: (response: ApiResponse<never>) => ({
        message: response.message ?? 'Password reset',
      }),
    }),
  }),
});

export const {
  useGetMeQuery,
  useUpdateProfileMutation,
  useUpdatePreferencesMutation,
  useUploadAvatarMutation,
  useStartEmailChangeMutation,
  useVerifyEmailChangeMutation,
  useResendEmailChangeOtpMutation,
  useLoginMutation,
  useLogoutMutation,
  useChangePasswordMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
} = authApi;