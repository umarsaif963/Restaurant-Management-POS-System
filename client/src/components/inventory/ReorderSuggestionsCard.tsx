import { CheckCircle2, RefreshCw } from 'lucide-react';
import type { InventoryItemProfile, ReorderSuggestionItem } from '@restaurant/shared';
import { Skeleton } from '@/components/ui/Skeleton';
import { STOCK_UNIT_LABELS } from '@/constants/inventory';
import { useGetReorderSuggestionsQuery } from '@/store/api/inventoryApi';

const WINDOW_DAYS = 14;
const LEAD_DAYS = 7;

interface ReorderSuggestionsCardProps {
  canManage: boolean;
  onRestock: (item: InventoryItemProfile, suggestedQuantity: string) => void;
  onRetry: () => void;
}

export function ReorderSuggestionsCard({ canManage, onRestock, onRetry }: ReorderSuggestionsCardProps) {
  const { data, isFetching, isError } = useGetReorderSuggestionsQuery({ windowDays: WINDOW_DAYS, leadDays: LEAD_DAYS });
  const suggestions = data?.items ?? [];

  return (
    <section className="overflow-hidden rounded-xl border border-forest-900/10 bg-cream shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b border-forest-900/[0.08] px-5 py-2.5">
        <div>
          <h2 className="text-[15px] font-bold tracking-tight text-forest-950">Reorder suggestions</h2>
          <p className="mt-0.5 text-xs text-forest-900/55">
            Consumption over the last {WINDOW_DAYS} days
          </p>
        </div>
        {suggestions.length > 0 && (
          <p className="inline-flex items-center gap-1.5 pt-0.5 text-xs font-bold text-amber-700">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            {suggestions.length} to restock
          </p>
        )}
      </header>

      {isError ? (
        <div className="flex flex-wrap items-center gap-3 px-5 py-4">
          <p className="text-sm text-forest-900/55">Could not compute reorder suggestions.</p>
          <button type="button" className="btn-secondary ml-auto" onClick={onRetry}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : isFetching && !data ? (
        <div className="space-y-3 px-5 py-3.5">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="ml-auto h-4 w-12" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-7 w-20 rounded-lg" />
            </div>
          ))}
        </div>
      ) : suggestions.length === 0 ? (
        <div className="flex items-center gap-3 px-5 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-600">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-forest-950">All stock levels are healthy</p>
            <p className="text-xs text-forest-900/55">No items are currently below their minimum stock level.</p>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-forest-900/[0.08]">
          {suggestions.map((suggestion: ReorderSuggestionItem) => {
            const item = suggestion.item;
            const daysLeft =
              suggestion.daysOfStock === null
                ? '—'
                : suggestion.daysOfStock === '0'
                  ? 'out of stock'
                  : `${suggestion.daysOfStock} days left`;
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 hover:bg-paper/40"
              >
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-[13px] font-bold text-forest-950">{item.name}</p>
                  {item.category && <p className="mt-0.5 truncate text-xs text-forest-900/55">{item.category}</p>}
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-x-6 gap-y-2">
                  <div className="min-w-[76px] text-right">
                    <p className="text-[13px] font-bold leading-snug tabular-nums text-forest-950">
                      {item.quantity}
                      <span className="ml-1 text-[11px] font-medium text-forest-900/55">
                        {STOCK_UNIT_LABELS[item.unit]}
                      </span>
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] ${
                        suggestion.daysOfStock === '0' ? 'font-medium text-red-600' : 'text-forest-900/55'
                      }`}
                    >
                      {daysLeft}
                    </p>
                  </div>
                  <div className="min-w-[56px] text-right">
                    <p className="text-[11px] text-forest-900/55">Suggested</p>
                    <p className="mt-0.5 text-[13px] font-bold leading-snug tabular-nums text-forest-950">
                      {suggestion.suggestedQuantity ?? '—'}
                    </p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      className="rounded-lg border border-forest-900/15 bg-cream px-4 py-1.5 text-xs font-bold text-forest-900 transition hover:border-forest-900/25 hover:bg-forest-50 active:translate-y-px focus:outline-none focus:ring-2 focus:ring-forest-300 focus:ring-offset-1"
                      onClick={() => onRestock(item, suggestion.suggestedQuantity ?? '')}
                    >
                      Restock
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
