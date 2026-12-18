import { describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  getCurrencyInfo,
  isSupportedCurrency,
  resolveCurrencyCode,
} from '@restaurant/shared';
import { fromCents, toCents } from '../../src/utils/money.js';
import { registerRestaurantSchema } from '../../src/validators/registration.schema.js';
import { updateSettingsBodySchema } from '../../src/validators/settings.schema.js';

describe('shared currency catalogue', () => {
  it('contains the active common currencies with complete metadata', () => {
    for (const code of ['PKR', 'USD', 'GBP', 'AED', 'SAR', 'EUR', 'CAD', 'AUD', 'JPY', 'KWD']) {
      const currency = getCurrencyInfo(code);
      expect(currency, code).toBeDefined();
      expect(currency!.country.length).toBeGreaterThan(0);
      expect(currency!.name.length).toBeGreaterThan(0);
      expect(currency!.symbol.length).toBeGreaterThan(0);
    }
    expect(getCurrencyInfo('PKR')).toMatchObject({
      country: 'Pakistan',
      name: 'Pakistani Rupee',
      symbol: '₨',
    });
    expect(getCurrencyInfo('AED')?.country).toBe('United Arab Emirates');
    expect(CURRENCIES.length).toBeGreaterThanOrEqual(150);
    expect(new Set(CURRENCIES.map((currency) => currency.code)).size).toBe(CURRENCIES.length);
  });

  it('knows the minor-unit precision of different currencies', () => {
    expect(getCurrencyInfo('JPY')?.decimals).toBe(0);
    expect(getCurrencyInfo('USD')?.decimals).toBe(2);
    expect(getCurrencyInfo('KWD')?.decimals).toBe(3);
    expect(getCurrencyInfo('BHD')?.decimals).toBe(3);
  });

  it('validates codes and resolves unknown values to the default', () => {
    expect(isSupportedCurrency('PKR')).toBe(true);
    expect(isSupportedCurrency('pkr')).toBe(true);
    expect(isSupportedCurrency('XYZ')).toBe(false);
    expect(isSupportedCurrency('')).toBe(false);
    expect(resolveCurrencyCode('aed')).toBe('AED');
    expect(resolveCurrencyCode('XYZ')).toBe(DEFAULT_CURRENCY);
    expect(resolveCurrencyCode(null)).toBe(DEFAULT_CURRENCY);
  });
});

describe('currency validation schemas', () => {
  const base = {
    restaurantName: 'Currency Kitchen',
    ownerName: 'Owner',
    email: 'owner@currency.test',
    password: 'Owner@12345',
    confirmPassword: 'Owner@12345',
  };

  it('accepts supported ISO codes and normalises case', () => {
    const parsed = registerRestaurantSchema.parse({ ...base, currency: 'pkr' });
    expect(parsed.currency).toBe('PKR');
  });

  it('rejects unsupported signup currency codes', () => {
    const result = registerRestaurantSchema.safeParse({ ...base, currency: 'XYZ' });
    expect(result.success).toBe(false);
  });

  it('rejects unsupported currency codes in settings updates', () => {
    const result = updateSettingsBodySchema.safeParse({
      restaurant: { currency: 'ZZZ' },
    });
    expect(result.success).toBe(false);
  });
});

describe('3-decimal money precision', () => {
  it('stores and returns thousandths without drift', () => {
    expect(toCents('12.345')).toBe(12345);
    expect(fromCents(12345)).toBe('12.345');
    expect(fromCents(toCents('0.5'))).toBe('0.500');
    expect(fromCents(0)).toBe('0.000');
  });
});
