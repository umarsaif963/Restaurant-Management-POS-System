import { z } from 'zod';
import { emailSchema, nameSchema, optionalPhoneSchema, passwordSchema } from './common.js';

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(128),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required').max(512),
  newPassword: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(128),
  newPassword: passwordSchema,
});

/**
 * Self-service profile update. Only personal details are editable here; role,
 * status and restaurant membership are managed through the employee admin.
 */
export const updateProfileSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    phone: optionalPhoneSchema.nullable(),
  })
  .refine(
    (data) => data.name !== undefined || data.email !== undefined || data.phone !== undefined,
    { message: 'Provide at least one field to update' },
  );