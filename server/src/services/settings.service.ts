import {
  isSupportedCurrency,
  type OrderType,
  type UpdateSettingsInput,
  type SettingsView,
} from '@restaurant/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import {
  assertLogoBuffer,
  deleteRestaurantLogoFile,
  saveRestaurantLogo,
} from '../utils/uploads.js';
import { toSettingsView } from './settings.mapper.js';

const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  DINE_IN: 'Dine-in',
  TAKEAWAY: 'Takeaway',
  DELIVERY: 'Delivery',
};

/**
 * Single-tenant restaurant configuration. The tenant scope extension limits
 * every query here to the signed-in user's restaurant.
 */
export async function getSettings(): Promise<SettingsView> {
  const record = await prisma.restaurantSettings.findFirst({
    include: { restaurant: true },
  });
  if (!record) {
    throw ApiError.notFound('Restaurant settings not found');
  }
  return toSettingsView(record);
}

async function requireSettings() {
  const record = await prisma.restaurantSettings.findFirst({
    include: { restaurant: { select: { id: true, logoUrl: true } } },
  });
  if (!record) {
    throw ApiError.notFound('Restaurant settings not found');
  }
  return record;
}

/**
 * Prisma stores SQL NULL for a `Json?` column via `Prisma.DbNull`; passing a
 * plain `null` is not assignable.
 */
function buildSettingsData(
  input: Exclude<UpdateSettingsInput['settings'], undefined>,
): Prisma.RestaurantSettingsUpdateInput {
  const { openingHours, ...rest } = input;
  const data: Prisma.RestaurantSettingsUpdateInput = rest;
  if ('openingHours' in input) {
    data.openingHours =
      openingHours === null || openingHours === undefined
        ? Prisma.DbNull
        : (openingHours as unknown as Prisma.InputJsonValue);
  }
  if ('maxDiscountPercent' in input) {
    data.maxDiscountPercent =
      input.maxDiscountPercent === null || input.maxDiscountPercent === undefined
        ? null
        : input.maxDiscountPercent;
  }
  return data;
}

interface EffectiveOrderSettings {
  orderTypeDineIn: boolean;
  orderTypeTakeaway: boolean;
  orderTypeDelivery: boolean;
  defaultOrderType: OrderType;
  serviceChargeEnabled: boolean;
  serviceChargeDineIn: boolean;
  serviceChargeTakeaway: boolean;
  serviceChargeDelivery: boolean;
}

function validateOrderSettings(next: EffectiveOrderSettings): void {
  const enabled: Record<OrderType, boolean> = {
    DINE_IN: next.orderTypeDineIn,
    TAKEAWAY: next.orderTypeTakeaway,
    DELIVERY: next.orderTypeDelivery,
  };
  if (!Object.values(enabled).some(Boolean)) {
    throw ApiError.badRequest('Enable at least one order type');
  }
  if (!enabled[next.defaultOrderType]) {
    throw ApiError.badRequest(
      `Default order type (${ORDER_TYPE_LABELS[next.defaultOrderType]}) must be enabled`,
    );
  }
  if (
    next.serviceChargeEnabled &&
    !next.serviceChargeDineIn &&
    !next.serviceChargeTakeaway &&
    !next.serviceChargeDelivery
  ) {
    throw ApiError.badRequest('Select at least one order type for the service charge');
  }
}

export async function updateSettings(input: UpdateSettingsInput): Promise<SettingsView> {
  const current = await requireSettings();

  // A tenant has one base currency. When either the restaurant profile or its
  // settings payload names a currency, both rows are updated to the same
  // validated ISO code so they can never drift apart. Historical order,
  // payment and inventory rows are intentionally left untouched — only future
  // formatting uses the new code.
  const requestedCurrency = input.restaurant?.currency ?? input.settings?.currency;
  if (requestedCurrency !== undefined && !isSupportedCurrency(requestedCurrency)) {
    throw ApiError.badRequest('Select a supported currency code');
  }
  const currency = requestedCurrency?.trim().toUpperCase();

  // Tax and service charge percentages are duplicated on Restaurant and
  // RestaurantSettings. Keep both rows in sync whichever side is updated.
  const taxPercentage = input.settings?.taxPercentage ?? input.restaurant?.taxPercentage;
  const serviceChargePct =
    input.settings?.serviceChargePct ?? input.restaurant?.serviceChargePct;

  const restaurantData: Prisma.RestaurantUpdateInput = { ...(input.restaurant ?? {}) };
  if (currency) restaurantData.currency = currency;
  if (taxPercentage !== undefined) restaurantData.taxPercentage = taxPercentage;
  if (serviceChargePct !== undefined) restaurantData.serviceChargePct = serviceChargePct;

  const settingsData: Prisma.RestaurantSettingsUpdateInput = input.settings
    ? buildSettingsData(input.settings)
    : {};
  if (currency) settingsData.currency = currency;
  if (taxPercentage !== undefined) settingsData.taxPercentage = taxPercentage;
  if (serviceChargePct !== undefined) settingsData.serviceChargePct = serviceChargePct;

  const settingsInput = input.settings;
  if (settingsInput) {
    validateOrderSettings({
      orderTypeDineIn: settingsInput.orderTypeDineIn ?? current.orderTypeDineIn,
      orderTypeTakeaway: settingsInput.orderTypeTakeaway ?? current.orderTypeTakeaway,
      orderTypeDelivery: settingsInput.orderTypeDelivery ?? current.orderTypeDelivery,
      defaultOrderType: settingsInput.defaultOrderType ?? current.defaultOrderType,
      serviceChargeEnabled: settingsInput.serviceChargeEnabled ?? current.serviceChargeEnabled,
      serviceChargeDineIn: settingsInput.serviceChargeDineIn ?? current.serviceChargeDineIn,
      serviceChargeTakeaway: settingsInput.serviceChargeTakeaway ?? current.serviceChargeTakeaway,
      serviceChargeDelivery:
        settingsInput.serviceChargeDelivery ?? current.serviceChargeDelivery,
    });
  }

  const updates: Prisma.PrismaPromise<unknown>[] = [];
  if (Object.keys(restaurantData).length > 0) {
    updates.push(
      prisma.restaurant.update({
        where: { id: current.restaurantId },
        data: restaurantData,
      }),
    );
  }
  if (Object.keys(settingsData).length > 0) {
    updates.push(
      prisma.restaurantSettings.update({
        where: { id: current.id },
        data: settingsData,
      }),
    );
  }

  if (updates.length > 0) {
    await prisma.$transaction(updates);
  }

  // If the logo URL was cleared or replaced through the general settings
  // payload, remove the old locally stored file once the write has succeeded.
  if (input.restaurant && 'logoUrl' in input.restaurant) {
    const nextLogo = input.restaurant.logoUrl ?? null;
    if (current.restaurant.logoUrl && current.restaurant.logoUrl !== nextLogo) {
      await deleteRestaurantLogoFile(current.restaurant.logoUrl);
    }
  }

  return getSettings();
}

/**
 * Stores an uploaded restaurant logo for the signed-in tenant and returns the
 * refreshed settings. The previous local file is removed after the new one is
 * saved and the database write succeeds.
 */
export async function updateRestaurantLogo(buffer: unknown): Promise<SettingsView> {
  const type = assertLogoBuffer(buffer);
  const current = await requireSettings();

  const logoUrl = await saveRestaurantLogo(buffer as Buffer, type);
  try {
    await prisma.restaurant.update({
      where: { id: current.restaurantId },
      data: { logoUrl },
    });
    if (current.restaurant.logoUrl && current.restaurant.logoUrl !== logoUrl) {
      await deleteRestaurantLogoFile(current.restaurant.logoUrl);
    }
    return getSettings();
  } catch (error) {
    await deleteRestaurantLogoFile(logoUrl);
    throw error;
  }
}

export async function removeRestaurantLogo(): Promise<SettingsView> {
  const current = await requireSettings();
  if (current.restaurant.logoUrl) {
    await prisma.restaurant.update({
      where: { id: current.restaurantId },
      data: { logoUrl: null },
    });
    await deleteRestaurantLogoFile(current.restaurant.logoUrl);
  }
  return getSettings();
}
