import { z } from 'zod';
import { emailSchema as baseEmailSchema } from './common.js';
import {
  CANCELLATION_POLICIES,
  DATE_FORMATS,
  ORDER_TYPES,
  RECEIPT_PAPER_SIZES,
  TIME_FORMATS,
  WEEKDAYS,
  isSupportedCurrency,
  isValidTimeZone,
} from '@restaurant/shared';
const emailSchema = z
  .union([baseEmailSchema, z.literal(''), z.null()])
  .transform((value) => (value === '' ? null : value));

const MAX = {
  logoUrl: 500,
  text: 300,
  longText: 1000,
  phone: 40,
} as const;

/**
 * Optional string where an empty value clears the field (null). Accepts a URL
 * when actually provided.
 */
export const optionalClearedText = (max: number, message: string) =>
  z
    .union([
      z
        .string()
        .trim()
        .max(max, message)
        .transform((value) => (value === '' ? null : value)),
      z.null(),
    ])
    .optional();

const optionalUrlSchema = z
  .string()
  .trim()
  .max(MAX.logoUrl, 'URL must be at most 500 characters')
  .transform((value) => (value === '' ? null : value))
  .pipe(z.union([z.null(), z.string().url('Enter a valid URL')]))
  .optional();

const percentageValueSchema = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, 'Enter a valid percentage (e.g. 10 or 7.5)')
  .refine((value) => Number.parseFloat(value) <= 100, 'Percentage cannot be more than 100');

export const percentageSchema = percentageValueSchema.optional();

export const currencySchema = z
  .string()
  .trim()
  .length(3, 'Currency must be a 3-letter code')
  .transform((value) => value.toUpperCase())
  .refine(isSupportedCurrency, 'Select a supported currency code')
  .optional();

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const shiftSchema = z
  .object({
    open: z.string().trim().regex(timePattern, 'Enter a time in HH:mm format'),
    close: z.string().trim().regex(timePattern, 'Enter a time in HH:mm format'),
  })
  .strict();

const dayScheduleSchema = z
  .object({
    enabled: z.boolean(),
    shifts: z.array(shiftSchema).max(4, 'A day can have at most 4 shifts'),
  })
  .strict();

const daySchedules = Object.fromEntries(
  WEEKDAYS.map((day) => [day, dayScheduleSchema]),
) as Record<(typeof WEEKDAYS)[number], typeof dayScheduleSchema>;

function minutesOf(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

const openingHoursSchema = z
  .object({
    days: z.object(daySchedules).strict(),
    temporarilyClosed: z.boolean(),
  })
  .strict()
  .superRefine((value, ctx) => {
    for (const day of WEEKDAYS) {
      const schedule = value.days[day];
      if (schedule.enabled && schedule.shifts.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['days', day, 'shifts'],
          message: 'Add at least one shift, or mark the day as closed',
        });
        continue;
      }
      const ranges = schedule.shifts.map((shift, index) => {
        if (shift.open === shift.close) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['days', day, 'shifts', index],
            message: 'Opening and closing times must be different',
          });
        }
        const start = minutesOf(shift.open);
        let end = minutesOf(shift.close);
        // A closing time earlier than the opening time is an overnight shift.
        if (end <= start) end += 24 * 60;
        return { index, start, end };
      });
      const sorted = [...ranges].sort((a, b) => a.start - b.start);
      for (let i = 1; i < sorted.length; i += 1) {
        if (sorted[i].start < sorted[i - 1].end) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['days', day, 'shifts', sorted[i].index],
            message: 'Shifts on the same day cannot overlap',
          });
        }
      }
    }
  });

const updateRestaurantSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required')
      .max(120, 'Name must be at most 120 characters')
      .optional(),
    logoUrl: optionalUrlSchema,
    address: optionalClearedText(MAX.text, 'Address must be at most 300 characters'),
    phone: optionalClearedText(MAX.phone, 'Phone must be at most 40 characters'),
    email: emailSchema.optional(),
    currency: currencySchema,
    taxPercentage: percentageSchema,
    serviceChargePct: percentageSchema,
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Provide at least one field to update',
  });

const updateSettingsSchema = z
  .object({
    currency: currencySchema,
    taxPercentage: percentageSchema,
    serviceChargePct: percentageSchema,
    receiptHeader: optionalClearedText(
      MAX.longText,
      'Receipt header must be at most 1000 characters',
    ),
    receiptFooter: optionalClearedText(
      MAX.longText,
      'Receipt footer must be at most 1000 characters',
    ),
    orderNumberPrefix: z
      .string()
      .trim()
      .min(1, 'Order number prefix is required')
      .max(12, 'Order number prefix must be at most 12 characters')
      .optional(),
    showTaxOnReceipt: z.boolean().optional(),
    showServiceChargeOnReceipt: z.boolean().optional(),
    openingHours: openingHoursSchema.nullable().optional(),
    timezone: z
      .string()
      .trim()
      .min(1, 'Select a time zone')
      .max(64, 'Time zone is too long')
      .refine(isValidTimeZone, 'Select a supported time zone')
      .optional(),
    dateFormat: z.enum(DATE_FORMATS).optional(),
    timeFormat: z.enum(TIME_FORMATS).optional(),
    taxEnabled: z.boolean().optional(),
    taxInclusive: z.boolean().optional(),
    serviceChargeEnabled: z.boolean().optional(),
    serviceChargeDineIn: z.boolean().optional(),
    serviceChargeTakeaway: z.boolean().optional(),
    serviceChargeDelivery: z.boolean().optional(),
    orderTypeDineIn: z.boolean().optional(),
    orderTypeTakeaway: z.boolean().optional(),
    orderTypeDelivery: z.boolean().optional(),
    defaultOrderType: z.enum(ORDER_TYPES).optional(),
    cancellationEnabled: z.boolean().optional(),
    cancellationPolicy: z.enum(CANCELLATION_POLICIES).optional(),
    discountEnabled: z.boolean().optional(),
    maxDiscountPercent: z.union([percentageValueSchema, z.null()]).optional(),
    showLogoOnReceipt: z.boolean().optional(),
    showCustomerOnReceipt: z.boolean().optional(),
    showOrderNumberOnReceipt: z.boolean().optional(),
    receiptPaperSize: z.enum(RECEIPT_PAPER_SIZES).optional(),
    autoPrintReceipt: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Provide at least one field to update',
  });

export const updateSettingsBodySchema = z
  .object({
    restaurant: updateRestaurantSchema.optional(),
    settings: updateSettingsSchema.optional(),
  })
  .refine((data) => data.restaurant !== undefined || data.settings !== undefined, {
    message: 'Provide restaurant or settings data to update',
  });
