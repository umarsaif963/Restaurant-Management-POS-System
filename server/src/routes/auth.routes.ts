import express, { Router, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import * as authController from '../controllers/auth.controller.js';
import * as authSchemas from '../validators/auth.schema.js';

const router = Router();

const rateLimitHandler: RequestHandler = (_req, res) => {
  res.status(429).json({ success: false, message: 'Too many requests. Please try again later.' });
};

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rateLimitHandler,
});

const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rateLimitHandler,
});

const resetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rateLimitHandler,
});

// Extra guard for the authenticated email-change OTP steps (per IP).
const emailChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rateLimitHandler,
});

const avatarLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: rateLimitHandler,
});

router.post(
  '/login',
  loginLimiter,
  validate({ body: authSchemas.loginSchema }),
  authController.login,
);

router.post('/refresh', authController.refresh);

router.post('/logout', authController.logout);

router.get('/me', authenticate(), authController.me);

router.patch(
  '/me',
  authenticate(),
  validate({ body: authSchemas.updateProfileSchema }),
  authController.updateProfile,
);

router.patch(
  '/me/preferences',
  authenticate(),
  validate({ body: authSchemas.updatePreferencesSchema }),
  authController.updatePreferences,
);

router.post(
  '/me/avatar',
  authenticate(),
  avatarLimiter,
  express.raw({
    type: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
    limit: '2mb',
  }),
  authController.uploadAvatar,
);

router.post(
  '/email-change/request',
  authenticate(),
  emailChangeLimiter,
  validate({ body: authSchemas.startEmailChangeSchema }),
  authController.startEmailChange,
);

router.post(
  '/email-change/verify',
  authenticate(),
  emailChangeLimiter,
  validate({ body: authSchemas.verifyEmailChangeSchema }),
  authController.verifyEmailChange,
);

router.post(
  '/email-change/resend',
  authenticate(),
  emailChangeLimiter,
  validate({ body: authSchemas.resendEmailChangeSchema }),
  authController.resendEmailChangeOtp,
);

router.post(
  '/change-password',
  authenticate(),
  validate({ body: authSchemas.changePasswordSchema }),
  authController.changePassword,
);

router.post(
  '/forgot-password',
  forgotLimiter,
  validate({ body: authSchemas.forgotPasswordSchema }),
  authController.forgotPassword,
);

router.post(
  '/reset-password',
  resetLimiter,
  validate({ body: authSchemas.resetPasswordSchema }),
  authController.resetPassword,
);

export default router;