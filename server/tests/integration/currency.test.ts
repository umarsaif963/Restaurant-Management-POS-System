import { describe, expect, it, vi } from 'vitest';
import type { RegisterRestaurantInput } from '@restaurant/shared';
import { prisma } from '../../src/config/prisma.js';
import { runWithScope } from '../../src/config/tenant-context.js';
import { registerRestaurant } from '../../src/services/registration.service.js';
import { requestSignupOtp, verifySignupOtp } from '../../src/services/signup-otp.service.js';
import { getSettings, updateSettings } from '../../src/services/settings.service.js';
import { createTenant } from '../helpers/factories.js';

interface CapturedEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const sentEmails = vi.hoisted(() => [] as CapturedEmail[]);

vi.mock('../../src/utils/mailer.js', () => ({
  isEmailConfigured: () => true,
  sendEmail: vi.fn(async (params: CapturedEmail) => {
    sentEmails.push(params);
  }),
}));

function signupInput(overrides: Partial<RegisterRestaurantInput> = {}): RegisterRestaurantInput {
  return {
    restaurantName: 'Currency Bistro',
    ownerName: 'Currency Owner',
    email: 'owner@currency-bistro.test',
    password: 'Owner@12345',
    confirmPassword: 'Owner@12345',
    ...overrides,
  };
}

function lastCodeFor(email: string): string {
  const mail = [...sentEmails].reverse().find((message) => message.to === email);
  const match = mail?.text.match(/\b(\d{6})\b/);
  if (!match) throw new Error(`No OTP code captured for ${email}`);
  return match[1];
}

describe('restaurant currency', () => {
  it.each(['PKR', 'USD', 'AED'])('registers a restaurant with %s for both venue and settings', async (code) => {
    const result = await registerRestaurant(
      signupInput({
        restaurantName: `Venue ${code}`,
        email: `owner-${code.toLowerCase()}@currency.test`,
        currency: code,
      }),
    );

    expect(result.user.restaurantCurrency).toBe(code);

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: result.restaurant.id },
      select: { currency: true },
    });
    expect(restaurant?.currency).toBe(code);

    const settings = await runWithScope(
      { kind: 'tenant', restaurantId: result.restaurant.id },
      () =>
        prisma.restaurantSettings.findUnique({
          where: { restaurantId: result.restaurant.id },
          select: { currency: true },
        }),
    );
    expect(settings?.currency).toBe(code);
  });

  it('rejects an unsupported currency code before creating a venue', async () => {
    const before = await prisma.restaurant.count();
    await expect(
      registerRestaurant(
        signupInput({ email: 'bad-currency@currency.test', currency: 'XYZ' }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(await prisma.restaurant.count()).toBe(before);
  });

  it('carries the chosen currency through the signup OTP flow', async () => {
    sentEmails.length = 0;
    const email = 'otp-pkr@currency.test';
    await requestSignupOtp(signupInput({ email, currency: 'pkr' }));

    const staged = await prisma.signupVerification.findUnique({ where: { email } });
    expect(staged?.currency).toBe('PKR');

    const result = await verifySignupOtp({ email, code: lastCodeFor(email) });
    expect(result.user.restaurantCurrency).toBe('PKR');
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: result.restaurant.id },
      select: { currency: true },
    });
    expect(restaurant?.currency).toBe('PKR');
  });

  it('rejects an unsupported currency before sending a signup code', async () => {
    sentEmails.length = 0;
    await expect(
      requestSignupOtp(
        signupInput({ email: 'bad-otp@currency.test', currency: 'ZZZ' }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(sentEmails).toHaveLength(0);
  });

  it('keeps the currency scoped to each restaurant and syncs settings on update', async () => {
    const alpha = await registerRestaurant(
      signupInput({ restaurantName: 'Alpha Currency', email: 'alpha@currency.test', currency: 'PKR' }),
    );
    const beta = await registerRestaurant(
      signupInput({ restaurantName: 'Beta Currency', email: 'beta@currency.test', currency: 'USD' }),
    );

    const updated = await runWithScope(
      { kind: 'tenant', restaurantId: alpha.restaurant.id },
      () => updateSettings({ restaurant: { currency: 'aed' } }),
    );
    expect(updated.restaurant.currency).toBe('AED');
    expect(updated.settings.currency).toBe('AED');

    // Beta's currency is untouched by Alpha's change.
    const betaSettings = await runWithScope(
      { kind: 'tenant', restaurantId: beta.restaurant.id },
      () => getSettings(),
    );
    expect(betaSettings.restaurant.currency).toBe('USD');
    expect(betaSettings.settings.currency).toBe('USD');

    // A tenant cannot modify another tenant's currency through the scoped client.
    await expect(
      runWithScope({ kind: 'tenant', restaurantId: alpha.restaurant.id }, () =>
        prisma.restaurant.update({
          where: { id: beta.restaurant.id },
          data: { currency: 'EUR' },
        }),
      ),
    ).rejects.toThrow();

    const betaRestaurant = await prisma.restaurant.findUnique({
      where: { id: beta.restaurant.id },
      select: { currency: true },
    });
    expect(betaRestaurant?.currency).toBe('USD');
  });

  it('rejects an unsupported currency in a settings update', async () => {
    const venue = await registerRestaurant(
      signupInput({ restaurantName: 'Guard Currency', email: 'guard@currency.test', currency: 'USD' }),
    );

    await expect(
      runWithScope({ kind: 'tenant', restaurantId: venue.restaurant.id }, () =>
        updateSettings({ restaurant: { currency: 'ZZZ' } }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });

    const stored = await prisma.restaurant.findUnique({
      where: { id: venue.restaurant.id },
      select: { currency: true },
    });
    expect(stored?.currency).toBe('USD');
  });

  it('keeps existing restaurant records and prices intact when currency changes', async () => {
    const venue = await registerRestaurant(
      signupInput({ restaurantName: 'History Currency', email: 'history@currency.test', currency: 'USD' }),
    );

    const category = await runWithScope(
      { kind: 'tenant', restaurantId: venue.restaurant.id },
      () =>
        prisma.menuCategory.create({
          data: { restaurantId: venue.restaurant.id, name: 'Mains' },
          select: { id: true },
        }),
    );
    const item = await runWithScope(
      { kind: 'tenant', restaurantId: venue.restaurant.id },
      () =>
        prisma.menuItem.create({
          data: {
            restaurantId: venue.restaurant.id,
            categoryId: category.id,
            name: 'Test Dish',
            price: '12.345',
          },
          select: { id: true, price: true },
        }),
    );

    await runWithScope({ kind: 'tenant', restaurantId: venue.restaurant.id }, () =>
      updateSettings({ restaurant: { currency: 'KWD' } }),
    );

    // The stored amount is unchanged numerically; only the display currency changed.
    const stored = await runWithScope(
      { kind: 'tenant', restaurantId: venue.restaurant.id },
      () =>
        prisma.menuItem.findUnique({
          where: { id: item.id },
          select: { price: true },
        }),
    );
    expect(stored?.price.toFixed(3)).toBe('12.345');
  });

  it('keeps legacy restaurants without changes compatible', async () => {
    const legacy = await createTenant({ name: 'Legacy Venue' });
    const row = await prisma.restaurant.findUnique({
      where: { id: legacy.restaurantId },
      select: { currency: true },
    });
    expect(row?.currency).toBe('USD');
  });
});
