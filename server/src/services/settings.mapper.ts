import type { OrderType, Restaurant, RestaurantSettings } from '@prisma/client';
import type {
  CancellationPolicy,
  DateFormat,
  OpeningDay,
  OpeningHoursConfig,
  ReceiptPaperSize,
  ReceiptView,
  RestaurantProfile,
  RestaurantSettingsProfile,
  SettingsView,
  TimeFormat,
  Weekday,
} from '@restaurant/shared';
import {
  CANCELLATION_POLICIES,
  DATE_FORMATS,
  ORDER_TYPES,
  RECEIPT_PAPER_SIZES,
  TIME_FORMATS,
  WEEKDAYS,
} from '@restaurant/shared';

export type SettingsRecord = RestaurantSettings & { restaurant: Restaurant };

const LEGACY_DAY_CODES: Record<string, Weekday> = {
  mon: 'monday',
  tue: 'tuesday',
  wed: 'wednesday',
  thu: 'thursday',
  fri: 'friday',
  sat: 'saturday',
  sun: 'sunday',
};

const SHIFT_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function closedDay(): OpeningDay {
  return { enabled: false, shifts: [] };
}

function emptyDays(): Record<Weekday, OpeningDay> {
  return {
    monday: closedDay(),
    tuesday: closedDay(),
    wednesday: closedDay(),
    thursday: closedDay(),
    friday: closedDay(),
    saturday: closedDay(),
    sunday: closedDay(),
  };
}

function normalizeShift(value: unknown): { open: string; close: string } | null {
  if (!value || typeof value !== 'object') return null;
  const shift = value as Record<string, unknown>;
  if (typeof shift.open !== 'string' || typeof shift.close !== 'string') return null;
  const open = shift.open.trim();
  const close = shift.close.trim();
  if (!SHIFT_PATTERN.test(open) || !SHIFT_PATTERN.test(close) || open === close) return null;
  return { open, close };
}

function normalizeDay(value: unknown): OpeningDay {
  if (!value) return closedDay();
  if (typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if ('shifts' in record || 'enabled' in record) {
      const shifts = Array.isArray(record.shifts)
        ? record.shifts.map(normalizeShift).filter((shift): shift is { open: string; close: string } => shift !== null)
        : [];
      return { enabled: record.enabled !== false && shifts.length > 0, shifts };
    }
  }
  // Legacy format: one "HH:mm - HH:mm" string per day.
  if (typeof value === 'string') {
    const match = value.match(/^([01]\d|2[0-3]):[0-5]\d\s*[-–]\s*([01]\d|2[0-3]):[0-5]\d$/);
    if (match) {
      const [open, close] = value.split(/\s*[-–]\s*/);
      if (open !== close) return { enabled: true, shifts: [{ open, close }] };
    }
  }
  return closedDay();
}

/**
 * Reads both the structured schedule written by the upgraded settings page and
 * the legacy flat map (`{ monday: '10:00 - 23:00' }`) still present on old rows.
 */
export function normalizeOpeningHours(raw: unknown): OpeningHoursConfig | null {
  if (raw === null || raw === undefined || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const structured = record.days && typeof record.days === 'object' && !Array.isArray(record.days);
  if (!structured && Object.keys(record).length === 0) return null;
  const sourceDays = (structured ? record.days : record) as Record<string, unknown>;
  const days = emptyDays();
  for (const day of WEEKDAYS) {
    const short = Object.entries(LEGACY_DAY_CODES).find(([, full]) => full === day)?.[0];
    const value = sourceDays[day] ?? (short ? sourceDays[short] : undefined);
    days[day] = normalizeDay(value);
  }
  return {
    days,
    temporarilyClosed: structured ? record.temporarilyClosed === true : false,
  };
}

function toDateEnum<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function toRestaurantProfile(restaurant: Restaurant): RestaurantProfile {
  return {
    id: restaurant.id,
    name: restaurant.name,
    logoUrl: restaurant.logoUrl,
    address: restaurant.address,
    phone: restaurant.phone,
    email: restaurant.email,
    currency: restaurant.currency,
    taxPercentage: restaurant.taxPercentage.toString(),
    serviceChargePct: restaurant.serviceChargePct.toString(),
    isActive: restaurant.isActive,
  };
}

export function toRestaurantSettingsProfile(
  settings: RestaurantSettings,
  restaurantCurrency?: string,
): RestaurantSettingsProfile {
  return {
    id: settings.id,
    // The Restaurant row is the canonical base-currency source for a tenant.
    currency: restaurantCurrency ?? settings.currency,
    taxPercentage: settings.taxPercentage.toString(),
    serviceChargePct: settings.serviceChargePct.toString(),
    receiptHeader: settings.receiptHeader,
    receiptFooter: settings.receiptFooter,
    orderNumberPrefix: settings.orderNumberPrefix,
    orderNumberStart: settings.orderNumberStart,
    openingHours: normalizeOpeningHours(settings.openingHours),
    showTaxOnReceipt: settings.showTaxOnReceipt,
    showServiceChargeOnReceipt: settings.showServiceChargeOnReceipt,
    timezone: settings.timezone || 'UTC',
    dateFormat: toDateEnum(settings.dateFormat, DATE_FORMATS, 'MM/DD/YYYY') as DateFormat,
    timeFormat: toDateEnum(settings.timeFormat, TIME_FORMATS, '12h') as TimeFormat,
    taxEnabled: settings.taxEnabled,
    taxInclusive: settings.taxInclusive,
    serviceChargeEnabled: settings.serviceChargeEnabled,
    serviceChargeDineIn: settings.serviceChargeDineIn,
    serviceChargeTakeaway: settings.serviceChargeTakeaway,
    serviceChargeDelivery: settings.serviceChargeDelivery,
    orderTypeDineIn: settings.orderTypeDineIn,
    orderTypeTakeaway: settings.orderTypeTakeaway,
    orderTypeDelivery: settings.orderTypeDelivery,
    defaultOrderType: toDateEnum<OrderType>(settings.defaultOrderType, ORDER_TYPES, 'DINE_IN'),
    cancellationEnabled: settings.cancellationEnabled,
    cancellationPolicy: toDateEnum<CancellationPolicy>(
      settings.cancellationPolicy,
      CANCELLATION_POLICIES,
      'PERMISSION',
    ),
    discountEnabled: settings.discountEnabled,
    maxDiscountPercent: settings.maxDiscountPercent ? settings.maxDiscountPercent.toString() : null,
    showLogoOnReceipt: settings.showLogoOnReceipt,
    showCustomerOnReceipt: settings.showCustomerOnReceipt,
    showOrderNumberOnReceipt: settings.showOrderNumberOnReceipt,
    receiptPaperSize: toDateEnum<ReceiptPaperSize>(
      settings.receiptPaperSize,
      RECEIPT_PAPER_SIZES,
      '80mm',
    ),
    autoPrintReceipt: settings.autoPrintReceipt,
  };
}

export function toSettingsView(record: SettingsRecord): SettingsView {
  return {
    restaurant: toRestaurantProfile(record.restaurant),
    settings: toRestaurantSettingsProfile(record, record.restaurant.currency),
  };
}

/** Receipt-relevant fields shared by the printed receipt and its payload. */
export type ReceiptSettings = Pick<
  ReceiptView,
  | 'restaurantName'
  | 'restaurantAddress'
  | 'restaurantPhone'
  | 'restaurantEmail'
  | 'restaurantLogoUrl'
  | 'currency'
  | 'receiptHeader'
  | 'receiptFooter'
  | 'showTaxOnReceipt'
  | 'showServiceChargeOnReceipt'
  | 'showLogoOnReceipt'
  | 'showCustomerOnReceipt'
  | 'showOrderNumberOnReceipt'
  | 'receiptPaperSize'
  | 'autoPrintReceipt'
  | 'taxEnabled'
  | 'taxInclusive'
  | 'timezone'
  | 'dateFormat'
  | 'timeFormat'
  | 'serviceChargePct'
  | 'taxPercentage'
>;
