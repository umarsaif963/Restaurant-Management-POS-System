import { useCallback } from 'react';
import { DEFAULT_CURRENCY } from '@restaurant/shared';
import { useAppSelector } from '@/store/hooks';
import { formatMoney as formatWithCurrency } from '@/utils/format';

/**
 * Currency context comes from the authenticated tenant session (the server
 * resolves it from the signed-in user's restaurant), never from a global
 * setting or a user-editable local value.
 */
export function useCurrency() {
  const raw = useAppSelector((state) => state.auth.user?.restaurantCurrency);
  const currency = raw?.trim().toUpperCase() || DEFAULT_CURRENCY;
  const formatMoney = useCallback(
    (value: string | number) => formatWithCurrency(value, currency),
    [currency],
  );
  return { currency, formatMoney };
}
