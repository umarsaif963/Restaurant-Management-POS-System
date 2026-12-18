import { DEFAULT_CURRENCY, getCurrencyInfo } from '@restaurant/shared';

export function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}m`);
  return parts.join(' ');
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatterFor(currency: string): Intl.NumberFormat {
  const cached = formatterCache.get(currency);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
  });
  formatterCache.set(currency, formatter);
  return formatter;
}

/**
 * Formats a monetary amount using the tenant's ISO 4217 currency code.
 *
 * Intl.NumberFormat applies the currency's own minor-unit precision (JPY has
 * 0 decimals, USD 2, KWD 3) and locale grouping/symbol placement, so no screen
 * hard-codes "$" or two decimal places. Amounts are only formatted — their
 * stored numeric value is never converted or altered.
 */
export function formatMoney(value: string | number, currency: string = DEFAULT_CURRENCY): string {
  const amount = typeof value === 'number' ? value : parseFloat(value);
  const code = (currency || DEFAULT_CURRENCY).trim().toUpperCase();
  const supported = getCurrencyInfo(code);

  if (!Number.isFinite(amount)) {
    return supported ? supported.code : code;
  }

  if (supported) {
    try {
      return formatterFor(supported.code).format(amount);
    } catch {
      // Fall through to the plain code-prefixed string below.
    }
  }

  // Unknown/legacy codes still display the stored amount without crashing.
  const sign = amount < 0 ? '-' : '';
  return `${sign}${code} ${Math.abs(amount).toFixed(2)}`;
}
