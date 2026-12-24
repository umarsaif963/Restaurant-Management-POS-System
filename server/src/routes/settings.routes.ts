import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/permissions.js';
import { validate } from '../middleware/validate.js';
import * as settingsController from '../controllers/settings.controller.js';
import { updateSettingsBodySchema } from '../validators/settings.schema.js';

const router = Router();

const logoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res: express.Response) => {
    res.status(429).json({ success: false, message: 'Too many requests. Please try again later.' });
  },
});

router.use(authenticate());

router.get('/', requirePermission('SETTINGS_READ'), settingsController.getSettings);
router.patch(
  '/',
  requirePermission('SETTINGS_WRITE'),
  validate({ body: updateSettingsBodySchema }),
  settingsController.updateSettings,
);
router.post(
  '/logo',
  requirePermission('SETTINGS_WRITE'),
  logoLimiter,
  express.raw({
    type: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
    limit: '2mb',
  }),
  settingsController.uploadLogo,
);
router.delete(
  '/logo',
  requirePermission('SETTINGS_WRITE'),
  settingsController.removeLogo,
);

export default router;
