import { describe, expect, it } from 'vitest';
import type { OpeningHoursConfig } from '@restaurant/shared';
import { WEEKDAYS } from '@restaurant/shared';
import { prisma } from '../../src/config/prisma.js';
import { runWithScope } from '../../src/config/tenant-context.js';
import { registerRestaurant } from '../../src/services/registration.service.js';
import {
  getSettings,
  removeRestaurantLogo,
  updateRestaurantLogo,
  updateSettings,
} from '../../src/services/settings.service.js';
import { updateSettingsBodySchema } from '../../src/validators/settings.schema.js';
import { createOrder, getOrder } from '../../src/services/order.service.js';
import { buildReceipt } from '../../src/services/receipt.service.js';
import { assertLogoBuffer, MAX_LOGO_BYTES } from '../../src/utils/uploads.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBPVP8 '),
]);

let counter = 0;

async function makeTenant(label = 'Settings') {
  counter += 1;
  const result = await registerRestaurant({
    restaurantName: `${label} ${counter}`,
    ownerName: 'Settings Owner',
    email: `settings-${counter}-${Date.now()}@settings.test`,
    password: 'Owner@12345',
    confirmPassword: 'Owner@12345',
    currency: 'USD',
  });
  return { restaurantId: result.restaurant.id, ownerId: result.user.id };
}

function asTenant<T>(restaurantId: string, fn: () => T): T {
  return runWithScope({ kind: 'tenant', restaurantId }, fn);
}

async function createMenuItem(restaurantId: string, price = '10.000', taxRate = '0') {
  return asTenant(restaurantId, async () => {
    const category = await prisma.menuCategory.create({
      data: { restaurantId, name: 'Mains' },
      select: { id: true },
    });
    return prisma.menuItem.create({
      data: {
        restaurantId,
        categoryId: category.id,
        name: 'Test Dish',
        price,
        taxRate,
      },
      select: { id: true },
    });
  });
}

function weeklyHours(
  overrides: Partial<OpeningHoursConfig['days']['monday']> = {},
): OpeningHoursConfig {
  const days = {} as OpeningHoursConfig['days'];
  for (const day of WEEKDAYS) {
    days[day] = {
      enabled: true,
      shifts: [{ open: '09:00', close: '17:00' }],
    };
  }
  days.monday = {
    enabled: overrides.enabled ?? true,
    shifts: overrides.shifts ?? [
      { open: '09:00', close: '14:00' },
      { open: '17:00', close: '22:00' },
    ],
  };
  return { days, temporarilyClosed: false };
}

describe('restaurant settings upgrade', () => {
  it('creates safe defaults for a new restaurant', async () => {
    const tenant = await makeTenant('Defaults');
    const view = await asTenant(tenant.restaurantId, () => getSettings());

    expect(view.settings.orderNumberPrefix).toBe('ORD');
    expect(view.settings.orderTypeDineIn).toBe(true);
    expect(view.settings.orderTypeTakeaway).toBe(true);
    expect(view.settings.orderTypeDelivery).toBe(true);
    expect(view.settings.defaultOrderType).toBe('DINE_IN');
    expect(view.settings.taxEnabled).toBe(true);
    expect(view.settings.taxInclusive).toBe(false);
    expect(view.settings.serviceChargeEnabled).toBe(true);
    expect(view.settings.serviceChargeDineIn).toBe(true);
    expect(view.settings.serviceChargeTakeaway).toBe(false);
    expect(view.settings.serviceChargeDelivery).toBe(false);
    expect(view.settings.cancellationEnabled).toBe(true);
    expect(view.settings.cancellationPolicy).toBe('PERMISSION');
    expect(view.settings.discountEnabled).toBe(true);
    expect(view.settings.maxDiscountPercent).toBeNull();
    expect(view.settings.receiptPaperSize).toBe('80mm');
    expect(view.settings.autoPrintReceipt).toBe(true);
    expect(view.settings.showLogoOnReceipt).toBe(true);
    expect(view.settings.showCustomerOnReceipt).toBe(true);
    expect(view.settings.showOrderNumberOnReceipt).toBe(true);
    expect(view.settings.timezone).toBe('UTC');
    expect(view.settings.dateFormat).toBe('MM/DD/YYYY');
    expect(view.settings.timeFormat).toBe('12h');
  });

  it('saves and returns every section and keeps legacy opening hours readable', async () => {
    const tenant = await makeTenant('Save');
    const hours = weeklyHours();
    hours.days.tuesday = {
      enabled: true,
      shifts: [
        { open: '10:00', close: '15:00' },
        { open: '18:00', close: '00:00' },
      ],
    };
    hours.temporarilyClosed = true;

    const payload = {
      restaurant: {
        name: 'Saved Venue',
        email: 'saved@venue.test',
        phone: '+1 555 010 9999',
        address: 'Road 1',
        currency: 'PKR',
      },
      settings: {
        timezone: 'Asia/Karachi',
        dateFormat: 'DD/MM/YYYY' as const,
        timeFormat: '24h' as const,
        taxEnabled: false,
        taxInclusive: true,
        taxPercentage: '7.5',
        serviceChargeEnabled: true,
        serviceChargePct: '5',
        serviceChargeDineIn: false,
        serviceChargeTakeaway: true,
        serviceChargeDelivery: false,
        orderNumberPrefix: 'BVS',
        orderTypeDineIn: true,
        orderTypeTakeaway: true,
        orderTypeDelivery: false,
        defaultOrderType: 'TAKEAWAY' as const,
        cancellationEnabled: true,
        cancellationPolicy: 'MANAGERS_ONLY' as const,
        discountEnabled: true,
        maxDiscountPercent: '15',
        receiptHeader: 'Saved header',
        receiptFooter: 'Saved footer',
        showLogoOnReceipt: false,
        showTaxOnReceipt: false,
        showServiceChargeOnReceipt: false,
        showCustomerOnReceipt: false,
        showOrderNumberOnReceipt: false,
        receiptPaperSize: '58mm' as const,
        autoPrintReceipt: false,
        openingHours: hours,
      },
    };

    expect(updateSettingsBodySchema.safeParse(payload).success).toBe(true);
    const saved = await asTenant(tenant.restaurantId, () => updateSettings(payload));

    expect(saved.restaurant.name).toBe('Saved Venue');
    expect(saved.restaurant.email).toBe('saved@venue.test');
    expect(saved.restaurant.currency).toBe('PKR');
    expect(saved.restaurant.taxPercentage).toBe('7.5');
    expect(saved.restaurant.serviceChargePct).toBe('5');
    expect(saved.settings.currency).toBe('PKR');
    expect(saved.settings.timezone).toBe('Asia/Karachi');
    expect(saved.settings.dateFormat).toBe('DD/MM/YYYY');
    expect(saved.settings.timeFormat).toBe('24h');
    expect(saved.settings.taxEnabled).toBe(false);
    expect(saved.settings.taxInclusive).toBe(true);
    expect(saved.settings.taxPercentage).toBe('7.5');
    expect(saved.settings.serviceChargeTakeaway).toBe(true);
    expect(saved.settings.serviceChargeDineIn).toBe(false);
    expect(saved.settings.orderNumberPrefix).toBe('BVS');
    expect(saved.settings.orderTypeDelivery).toBe(false);
    expect(saved.settings.defaultOrderType).toBe('TAKEAWAY');
    expect(saved.settings.cancellationPolicy).toBe('MANAGERS_ONLY');
    expect(saved.settings.maxDiscountPercent).toBe('15');
    expect(saved.settings.receiptHeader).toBe('Saved header');
    expect(saved.settings.receiptPaperSize).toBe('58mm');
    expect(saved.settings.autoPrintReceipt).toBe(false);
    expect(saved.settings.showLogoOnReceipt).toBe(false);
    expect(saved.settings.showCustomerOnReceipt).toBe(false);
    expect(saved.settings.showOrderNumberOnReceipt).toBe(false);
    expect(saved.settings.openingHours?.temporarilyClosed).toBe(true);
    expect(saved.settings.openingHours?.days.monday.shifts).toHaveLength(2);
    expect(saved.settings.openingHours?.days.tuesday.shifts[1]).toEqual({
      open: '18:00',
      close: '00:00',
    });

    // Stored row carries the structured schedule, and reading it again returns
    // the same configuration after a fresh query.
    const reloaded = await asTenant(tenant.restaurantId, () => getSettings());
    expect(reloaded.settings).toEqual(saved.settings);
    const raw = await asTenant(tenant.restaurantId, () =>
      prisma.restaurantSettings.findFirst({ select: { timezone: true, receiptPaperSize: true } }),
    );
    expect(raw).toEqual({ timezone: 'Asia/Karachi', receiptPaperSize: '58mm' });
  });

  it('reads legacy flat opening-hours records from existing restaurants', async () => {
    const tenant = await makeTenant('Legacy');
    await asTenant(tenant.restaurantId, () =>
      prisma.restaurantSettings.updateMany({
        where: { restaurantId: tenant.restaurantId },
        data: {
          openingHours: {
            monday: '10:00 - 23:00',
            tuesday: '10:00 - 23:00',
            friday: '10:00 - 00:00',
          },
        },
      }),
    );
    const view = await asTenant(tenant.restaurantId, () => getSettings());
    expect(view.settings.openingHours?.days.monday).toEqual({
      enabled: true,
      shifts: [{ open: '10:00', close: '23:00' }],
    });
    expect(view.settings.openingHours?.days.friday).toEqual({
      enabled: true,
      shifts: [{ open: '10:00', close: '00:00' }],
    });
    expect(view.settings.openingHours?.days.sunday).toEqual({ enabled: false, shifts: [] });
    expect(view.settings.openingHours?.temporarilyClosed).toBe(false);
  });

  it('rejects invalid values and unsupported cross-field combinations', async () => {
    const tenant = await makeTenant('Validation');

    const invalidBodies = [
      { settings: { taxPercentage: '150' } },
      { settings: { serviceChargePct: 'abc' } },
      { settings: { maxDiscountPercent: '101' } },
      { settings: { receiptPaperSize: '100mm' } },
      { settings: { timezone: 'Mars/Olympus' } },
      { settings: { dateFormat: 'ISO' } },
      { settings: { defaultOrderType: 'PICKUP' } },
      { settings: { cancellationPolicy: 'EVERYONE' } },
      {
        settings: {
          openingHours: weeklyHours({
            shifts: [
              { open: '09:00', close: '14:00' },
              { open: '13:00', close: '17:00' },
            ],
          }),
        },
      },
      { settings: { openingHours: weeklyHours({ shifts: [] }) } },
      {
        settings: {
          openingHours: weeklyHours({ shifts: [{ open: '09:00', close: '09:00' }] }),
        },
      },
    ];
    for (const body of invalidBodies) {
      expect(updateSettingsBodySchema.safeParse(body).success, JSON.stringify(body)).toBe(false);
    }
    // Overnight shift and split shifts are supported.
    expect(
      updateSettingsBodySchema.safeParse({
        settings: {
          openingHours: weeklyHours({
            shifts: [
              { open: '18:00', close: '02:00' },
              { open: '09:00', close: '12:00' },
            ],
          }),
        },
      }).success,
    ).toBe(true);

    await expect(
      asTenant(tenant.restaurantId, () =>
        updateSettings({ settings: { defaultOrderType: 'DELIVERY', orderTypeDelivery: false } }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      asTenant(tenant.restaurantId, () =>
        updateSettings({
          settings: {
            orderTypeDineIn: false,
            orderTypeTakeaway: false,
            orderTypeDelivery: false,
          },
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      asTenant(tenant.restaurantId, () =>
        updateSettings({
          settings: {
            serviceChargeEnabled: true,
            serviceChargeDineIn: false,
            serviceChargeTakeaway: false,
            serviceChargeDelivery: false,
          },
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });

    const unchanged = await asTenant(tenant.restaurantId, () => getSettings());
    expect(unchanged.settings.defaultOrderType).toBe('DINE_IN');
    expect(unchanged.settings.orderTypeDineIn).toBe(true);
  });

  it('keeps settings isolated per tenant', async () => {
    const alpha = await makeTenant('Alpha');
    const beta = await makeTenant('Beta');

    await asTenant(alpha.restaurantId, () =>
      updateSettings({
        restaurant: { name: 'Alpha Kitchen', currency: 'AED' },
        settings: {
          timezone: 'Asia/Dubai',
          orderNumberPrefix: 'ALP',
          receiptPaperSize: 'A4',
          openingHours: weeklyHours(),
        },
      }),
    );

    const alphaView = await asTenant(alpha.restaurantId, () => getSettings());
    const betaView = await asTenant(beta.restaurantId, () => getSettings());
    expect(alphaView.restaurant.name).toBe('Alpha Kitchen');
    expect(alphaView.settings.orderNumberPrefix).toBe('ALP');
    expect(alphaView.settings.receiptPaperSize).toBe('A4');
    expect(alphaView.settings.openingHours?.days.monday.shifts).toHaveLength(2);

    expect(betaView.restaurant.name).not.toBe('Alpha Kitchen');
    expect(betaView.restaurant.currency).toBe('USD');
    expect(betaView.settings.timezone).toBe('UTC');
    expect(betaView.settings.orderNumberPrefix).toBe('ORD');
    expect(betaView.settings.receiptPaperSize).toBe('80mm');
    expect(betaView.settings.openingHours).toBeNull();
  });

  it('validates and stores a restaurant logo through the upload service', async () => {
    const tenant = await makeTenant('Logo');
    expect(assertLogoBuffer(PNG)).toBe('png');
    expect(assertLogoBuffer(JPG)).toBe('jpg');
    expect(assertLogoBuffer(WEBP)).toBe('webp');
    expect(() => assertLogoBuffer(Buffer.from('not an image'))).toThrowError(/Unsupported image/i);
    expect(() => assertLogoBuffer(Buffer.alloc(MAX_LOGO_BYTES + 1, 0xff))).toThrowError(/too large/i);

    const uploaded = await asTenant(tenant.restaurantId, () => updateRestaurantLogo(PNG));
    expect(uploaded.restaurant.logoUrl).toMatch(/\/api\/uploads\/restaurant-logos\/.+\.png$/);
    const savedUrl = uploaded.restaurant.logoUrl;

    const replaced = await asTenant(tenant.restaurantId, () =>
      updateRestaurantLogo(JPG),
    );
    expect(replaced.restaurant.logoUrl).not.toBe(savedUrl);
    expect(replaced.restaurant.logoUrl).toMatch(/\.jpg$/);

    await expect(
      asTenant(tenant.restaurantId, () => updateRestaurantLogo(Buffer.from('garbage'))),
    ).rejects.toMatchObject({ statusCode: 415 });

    const removed = await asTenant(tenant.restaurantId, () => removeRestaurantLogo());
    expect(removed.restaurant.logoUrl).toBeNull();
  });

  it('applies tax, service charge, order types and discounts to new orders only', async () => {
    const tenant = await makeTenant('Pricing');
    const item = await createMenuItem(tenant.restaurantId, '10.000', '0');

    await asTenant(tenant.restaurantId, () =>
      updateSettings({
        settings: {
          taxEnabled: true,
          taxInclusive: false,
          taxPercentage: '10',
          serviceChargeEnabled: true,
          serviceChargePct: '5',
          serviceChargeDineIn: true,
          serviceChargeTakeaway: false,
          serviceChargeDelivery: false,
          orderTypeDineIn: true,
          orderTypeTakeaway: true,
          orderTypeDelivery: true,
          defaultOrderType: 'DINE_IN',
        },
      }),
    );

    const first = await asTenant(tenant.restaurantId, () =>
      createOrder(tenant.ownerId, { items: [{ menuItemId: item.id, quantity: 1 }] }),
    );
    expect(first.orderType).toBe('DINE_IN');
    expect(Number(first.subtotal)).toBe(10);
    expect(Number(first.taxAmount)).toBe(1);
    expect(Number(first.serviceChargeAmount)).toBe(0.5);
    expect(Number(first.grandTotal)).toBe(11.5);

    // Changing pricing rules must not rewrite historical orders.
    await asTenant(tenant.restaurantId, () =>
      updateSettings({
        settings: {
          taxEnabled: false,
          taxInclusive: false,
          taxPercentage: '20',
          serviceChargeEnabled: false,
          orderTypeDineIn: false,
          orderTypeTakeaway: true,
          defaultOrderType: 'TAKEAWAY',
        },
      }),
    );
    const historical = await asTenant(tenant.restaurantId, () => getOrder(first.id));
    expect(Number(historical.subtotal)).toBe(10);
    expect(Number(historical.taxAmount)).toBe(1);
    expect(Number(historical.serviceChargeAmount)).toBe(0.5);
    expect(Number(historical.grandTotal)).toBe(11.5);

    const second = await asTenant(tenant.restaurantId, () =>
      createOrder(tenant.ownerId, { items: [{ menuItemId: item.id, quantity: 1 }] }),
    );
    expect(second.orderType).toBe('TAKEAWAY');
    expect(Number(second.taxAmount)).toBe(0);
    expect(Number(second.serviceChargeAmount)).toBe(0);
    expect(Number(second.grandTotal)).toBe(10);

    // A disabled order type cannot be created or set on an existing order.
    await expect(
      asTenant(tenant.restaurantId, () =>
        createOrder(tenant.ownerId, {
          orderType: 'DINE_IN',
          items: [{ menuItemId: item.id, quantity: 1 }],
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });

    // Inclusive tax stays inside the menu price.
    await asTenant(tenant.restaurantId, () =>
      updateSettings({
        settings: {
          taxEnabled: true,
          taxInclusive: true,
          taxPercentage: '10',
          serviceChargeEnabled: false,
          orderTypeDineIn: true,
          defaultOrderType: 'DINE_IN',
        },
      }),
    );
    const inclusive = await asTenant(tenant.restaurantId, () =>
      createOrder(tenant.ownerId, { items: [{ menuItemId: item.id, quantity: 1 }] }),
    );
    expect(Number(inclusive.subtotal)).toBe(10);
    expect(Number(inclusive.taxAmount)).toBe(0.909);
    expect(Number(inclusive.grandTotal)).toBe(10);

    // Service charge follows its per-order-type switch.
    await asTenant(tenant.restaurantId, () =>
      updateSettings({
        settings: {
          taxEnabled: true,
          taxInclusive: false,
          taxPercentage: '10',
          serviceChargeEnabled: true,
          serviceChargePct: '5',
          serviceChargeDineIn: false,
          serviceChargeTakeaway: true,
          serviceChargeDelivery: false,
        },
      }),
    );
    const takeaway = await asTenant(tenant.restaurantId, () =>
      createOrder(tenant.ownerId, {
        orderType: 'TAKEAWAY',
        items: [{ menuItemId: item.id, quantity: 1 }],
      }),
    );
    expect(Number(takeaway.serviceChargeAmount)).toBe(0.5);
    expect(Number(takeaway.taxAmount)).toBe(1);
    expect(Number(takeaway.grandTotal)).toBe(11.5);
  });

  it('enforces discount enablement and a maximum discount percentage', async () => {
    const tenant = await makeTenant('Discounts');
    const item = await createMenuItem(tenant.restaurantId, '10.000', '0');

    await asTenant(tenant.restaurantId, () =>
      updateSettings({
        settings: {
          taxEnabled: false,
          serviceChargeEnabled: false,
          discountEnabled: false,
        },
      }),
    );
    await expect(
      asTenant(tenant.restaurantId, () =>
        createOrder(tenant.ownerId, {
          discountAmount: '1.000',
          items: [{ menuItemId: item.id, quantity: 1 }],
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });

    await asTenant(tenant.restaurantId, () =>
      updateSettings({ settings: { discountEnabled: true, maxDiscountPercent: '10' } }),
    );
    await expect(
      asTenant(tenant.restaurantId, () =>
        createOrder(tenant.ownerId, {
          discountAmount: '1.500',
          items: [{ menuItemId: item.id, quantity: 1 }],
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });

    const allowed = await asTenant(tenant.restaurantId, () =>
      createOrder(tenant.ownerId, {
        discountAmount: '1.000',
        items: [{ menuItemId: item.id, quantity: 1 }],
      }),
    );
    expect(Number(allowed.discountAmount)).toBe(1);
    expect(Number(allowed.grandTotal)).toBe(9);
  });

  it('returns saved receipt and regional settings in the receipt payload', async () => {
    const tenant = await makeTenant('Receipt');
    const item = await createMenuItem(tenant.restaurantId, '10.000', '0');
    const order = await asTenant(tenant.restaurantId, () =>
      createOrder(tenant.ownerId, { items: [{ menuItemId: item.id, quantity: 1 }] }),
    );

    await asTenant(tenant.restaurantId, () =>
      updateSettings({
        restaurant: { name: 'Receipt Bistro' },
        settings: {
          receiptHeader: 'Saved receipt header',
          receiptFooter: 'Saved receipt footer',
          showTaxOnReceipt: true,
          showServiceChargeOnReceipt: false,
          showLogoOnReceipt: true,
          showCustomerOnReceipt: false,
          showOrderNumberOnReceipt: false,
          receiptPaperSize: '58mm',
          autoPrintReceipt: false,
          timezone: 'Asia/Karachi',
          dateFormat: 'DD/MM/YYYY',
          timeFormat: '24h',
          taxInclusive: true,
        },
      }),
    );
    const logo = await asTenant(tenant.restaurantId, () => updateRestaurantLogo(PNG));

    const receipt = await asTenant(tenant.restaurantId, () => buildReceipt(order.id));
    expect(receipt.restaurantName).toBe('Receipt Bistro');
    expect(receipt.restaurantLogoUrl).toBe(logo.restaurant.logoUrl);
    expect(receipt.receiptHeader).toBe('Saved receipt header');
    expect(receipt.receiptFooter).toBe('Saved receipt footer');
    expect(receipt.showTaxOnReceipt).toBe(true);
    expect(receipt.showServiceChargeOnReceipt).toBe(false);
    expect(receipt.showLogoOnReceipt).toBe(true);
    expect(receipt.showCustomerOnReceipt).toBe(false);
    expect(receipt.showOrderNumberOnReceipt).toBe(false);
    expect(receipt.receiptPaperSize).toBe('58mm');
    expect(receipt.autoPrintReceipt).toBe(false);
    expect(receipt.taxInclusive).toBe(true);
    expect(receipt.timezone).toBe('Asia/Karachi');
    expect(receipt.dateFormat).toBe('DD/MM/YYYY');
    expect(receipt.timeFormat).toBe('24h');

    await asTenant(tenant.restaurantId, () => removeRestaurantLogo());
  });
});
