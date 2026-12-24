/**
 * Exact integer money helpers. Amounts are converted to an integer number of
 * thousandths (3 decimal places) for arithmetic, then formatted back to a
 * 3-decimal string so floating-point drift never enters the database.
 *
 * Three decimal places cover every active ISO 4217 currency (0, 2 or 3
 * decimals) without rounding KWD/BHD/OMR-style currencies. Display formatting
 * still uses each currency's own precision via Intl.NumberFormat.
 */

export const MONEY_DECIMALS = 3;
export const MONEY_FACTOR = 10 ** MONEY_DECIMALS;

export function toCents(value: string | number): number {
  if (typeof value === 'number') {
    return Math.round(value * MONEY_FACTOR);
  }
  return Math.round(parseFloat(value) * MONEY_FACTOR);
}

export function fromCents(cents: number): string {
  return (cents / MONEY_FACTOR).toFixed(MONEY_DECIMALS);
}

/** Percentage applied to a money amount, exact to 2 decimal places. */
export function percentOf(amountCents: number, percent: string | number): number {
  const pts = Math.round(parseFloat(String(percent)) * 100);
  return Math.round((amountCents * pts) / 10_000);
}

/**
 * Tax portion already contained in a tax-inclusive amount. For a gross amount
 * `A` and rate `p%`, the included tax is `A * p / (100 + p)`.
 */
export function taxIncludedIn(amountCents: number, percent: string | number): number {
  const pts = Math.round(parseFloat(String(percent)) * 100);
  if (!Number.isFinite(pts) || pts <= 0) return 0;
  return Math.round((amountCents * pts) / (10_000 + pts));
}