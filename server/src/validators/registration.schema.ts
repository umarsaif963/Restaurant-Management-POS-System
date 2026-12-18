import { z } from 'zod';
import { isSupportedCurrency } from '@restaurant/shared';
import { emailSchema, nameSchema, optionalPhoneSchema, passwordSchema } from './common.js';

/**
 * Public restaurant sign-up. The account created here always becomes the
 * restaurant owner (ADMIN) of a brand new tenant; there is no way to pick a
 * platform role from this form.
 */
export const registerRestaurantSchema = z
  .object({
    restaurantName: nameSchema.min(2, 'Restaurant name must be at least 2 characters'),
    ownerName: nameSchema,
    email: emailSchema,
    phone: optionalPhoneSchema.nullable(),
    password: passwordSchema,
    confirmPassword: z.string(),
    address: z
      .string()
      .trim()
      .max(255, 'Address must be at most 255 characters')
      .transform((value) => (value === '' ? null : value))
      .optional()
      .nullable(),
    currency: z
      .string()
      .trim()
      .length(3, 'Use a three letter currency code, for example USD')
      .transform((value) => value.toUpperCase())
      .refine(isSupportedCurrency, 'Select a supported currency code')
      .optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type RegisterRestaurantBody = z.infer<typeof registerRestaurantSchema>;

/**
 * Step 2 of sign-up: the emailed code.
 */
export const verifySignupOtpSchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your email'),
});

/** Ask for a fresh code for a pending sign-up. */
export const resendSignupOtpSchema = z.object({
  email: emailSchema,
});
