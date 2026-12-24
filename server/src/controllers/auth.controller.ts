import type { Request, Response } from 'express';
import type {
  ChangePasswordInput,
  EmailChangeDispatch,
  EmailChangeStep,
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
import { COOKIE_NAMES } from '../config/auth.js';
import * as authService from '../services/auth.service.js';
import * as avatarService from '../services/avatar.service.js';
import * as emailChangeService from '../services/email-change.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { clearAuthCookies, setAuthCookies } from '../utils/cookies.js';

function getClientMeta(req: Request): { ip?: string; userAgent?: string } {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent')?.slice(0, 256),
  };
}

export const login = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as LoginInput;
  const result = await authService.login({ ...body, ...getClientMeta(req) });
  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(200).json({ success: true, data: { user: result.user } });
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.[COOKIE_NAMES.REFRESH] as string | undefined;
  const result = await authService.refreshSession({ refreshToken, ...getClientMeta(req) });
  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(200).json({ success: true, data: { user: result.user } });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.[COOKIE_NAMES.REFRESH] as string | undefined;
  await authService.logout({ refreshToken });
  clearAuthCookies(res);
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getAuthUser(req.authenticated!.userId);
  res.status(200).json({ success: true, data: { user } });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as UpdateProfileInput;
  const user = await authService.updateProfile({
    userId: req.authenticated!.userId,
    name: body.name,
    phone: body.phone,
  });
  res.status(200).json({ success: true, message: 'Profile updated', data: { user } });
});

export const updatePreferences = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as UpdatePreferencesInput;
  const user = await authService.updatePreferences({
    userId: req.authenticated!.userId,
    themePreference: body.themePreference,
  });
  res.status(200).json({ success: true, message: 'Preferences updated', data: { user } });
});

export const uploadAvatar = asyncHandler(async (req: Request, res: Response) => {
  const user = await avatarService.updateAvatar({
    userId: req.authenticated!.userId,
    buffer: req.body,
  });
  res.status(200).json({ success: true, message: 'Profile picture updated', data: { user } });
});

export const startEmailChange = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as StartEmailChangeInput;
  const data = await emailChangeService.requestEmailChange({
    userId: req.authenticated!.userId,
    newEmail: body.newEmail,
  });
  res.status(200).json({
    success: true,
    message: 'Verification code sent to your current email',
    data,
  });
});

export const verifyEmailChange = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as VerifyEmailChangeInput;
  const data: EmailChangeVerification = await emailChangeService.verifyEmailChange({
    userId: req.authenticated!.userId,
    code: body.code,
  });
  res.status(200).json({
    success: true,
    message: data.completed ? 'Email updated' : 'Code verified',
    data,
  });
});

export const resendEmailChangeOtp = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as ResendEmailChangeOtpInput;
  const data: EmailChangeDispatch = await emailChangeService.resendEmailChangeOtp({
    userId: req.authenticated!.userId,
    step: body.step as EmailChangeStep,
  });
  res.status(200).json({
    success: true,
    message: 'Verification code sent',
    data,
  });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as ChangePasswordInput;
  await authService.changePassword({
    userId: req.authenticated!.userId,
    currentPassword: body.currentPassword,
    newPassword: body.newPassword,
    keepSessionId: req.authenticated!.sessionId,
  });
  res.status(200).json({ success: true, message: 'Password changed successfully' });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as ForgotPasswordInput;
  await authService.forgotPassword({ email: body.email });
  res.status(200).json({
    success: true,
    message: 'If an account exists for that email, a password reset link has been sent.',
  });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const body = req.validatedBody as ResetPasswordInput;
  await authService.resetPassword({ token: body.token, newPassword: body.newPassword });
  res.status(200).json({
    success: true,
    message: 'Password has been reset. You can now log in.',
  });
});