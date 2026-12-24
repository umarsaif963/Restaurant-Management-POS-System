/** Integer minor-unit money math shared by POS cart-side computations. */
export const MONEY_DECIMALS = 3;
export const MONEY_FACTOR = 10 ** MONEY_DECIMALS;

function toCents(value: string | number): number {
  return Math.round((typeof value === 'number' ? value : parseFloat(value)) * MONEY_FACTOR);
}

function fromCents(cents: number): string {
  return (cents / MONEY_FACTOR).toFixed(MONEY_DECIMALS);
}

function percentOf(amountCents: number, percent: string | number): number {
  const pts = Math.round(parseFloat(String(percent)) * 100);
  return Math.round((amountCents * pts) / 10_000);
}

/**
 * Tax portion already contained in a tax-inclusive amount. For a gross amount
 * `A` and rate `p%`, the included tax is `A * p / (100 + p)`.
 */
function taxIncludedIn(amountCents: number, percent: string | number): number {
  const pts = Math.round(parseFloat(String(percent)) * 100);
  if (!Number.isFinite(pts) || pts <= 0) return 0;
  return Math.round((amountCents * pts) / (10_000 + pts));
}

export { toCents, fromCents, percentOf, taxIncludedIn };
