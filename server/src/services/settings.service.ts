import { isSupportedCurrency, type UpdateSettingsInput, type SettingsView } from '@restaurant/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { toSettingsView } from './settings.mapper.js';

/**
 * Single-tenant restaurant configuration (module 4). The seed creates exactly
 * one `Restaurant` plus its `RestaurantSettings` row.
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

async function requireSettings(): Promise<{ id: string; restaurantId: string }> {
  const record = await prisma.restaurantSettings.findFirst({
    select: { id: true, restaurantId: true },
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
  const data: Prisma.RestaurantSettingsUpdateInput = {};
  Object.assign(data, input);
  if ('openingHours' in input) {
    data.openingHours =
      input.openingHours === null ? Prisma.DbNull : input.openingHours;
  }
  return data;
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

  const restaurantData: Prisma.RestaurantUpdateInput = { ...(input.restaurant ?? {}) };
  if (currency) restaurantData.currency = currency;

  const settingsData: Prisma.RestaurantSettingsUpdateInput = input.settings
    ? buildSettingsData(input.settings)
    : {};
  if (currency) settingsData.currency = currency;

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

  return getSettings();
}