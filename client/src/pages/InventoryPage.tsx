import { useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { InventoryItemProfile, InventoryTransactionType, ListInventoryItemsQuery, StockHealth, UserRole } from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ItemFormModal } from '@/components/inventory/ItemFormModal';
import { TransactionModal } from '@/components/inventory/TransactionModal';
import { TransactionsModal } from '@/components/inventory/TransactionsModal';
import { ReorderSuggestionsCard } from '@/components/inventory/ReorderSuggestionsCard';
import {
  useDeleteInventoryItemMutation,
  useListInventoryItemQuery,
} from '@/store/api/inventoryApi';
import { useAppSelector } from '@/store/hooks';
import { useToast } from '@/hooks/useToast';
import { useDebounce } from '@/hooks/useDebounce';
import { STOCK_HEALTH_LABELS, STOCK_UNIT_LABELS } from '@/constants/inventory';
import { useCurrency } from '@/hooks/useCurrency';

const PAGE_SIZE = 20;
const MANAGER_ROLES: readonly UserRole[] = ['ADMIN', 'MANAGER'];

const TH_BASE =
  '!border-b !border-forest-900/[0.08] !bg-paper/60 !px-3 !py-2.5 !text-left !text-[11px] !font-semibold !normal-case !tracking-normal !text-forest-900/55';

const SUMMARY_VALUE_TONE = {
  slate: 'text-forest-950',
  green: 'text-forest-700',
  amber: 'text-amber-600',
  red: 'text-red-600',
} as const;

const STOCK_HEALTH_DOT: Record<StockHealth, string> = {
  IN_STOCK: 'bg-forest-600',
  LOW_STOCK: 'bg-amber-500',
  OUT_OF_STOCK: 'bg-red-500',
};

const STOCK_HEALTH_TEXT: Record<StockHealth, string> = {
  IN_STOCK: 'text-forest-800',
  LOW_STOCK: 'text-amber-700',
  OUT_OF_STOCK: 'text-red-700',
};

function SummaryStat({
  label,
  value,
  tone,
  loading,
  active,
  onClick,
}: {
  label: string;
  value: number | null;
  tone: keyof typeof SUMMARY_VALUE_TONE;
  loading: boolean;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative px-5 py-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-clay-500 ${
        active ? 'bg-paper/70' : 'bg-cream hover:bg-paper/40'
      }`}
    >
      <span className={`block text-[11px] font-medium ${active ? 'text-forest-900/65' : 'text-forest-900/50'}`}>
        {label}
      </span>
      {loading || value === null ? (
        <Skeleton className="mt-2 h-6 w-10" />
      ) : (
        <span
          className={`mt-1.5 block text-2xl font-bold leading-none tabular-nums tracking-[-0.02em] ${SUMMARY_VALUE_TONE[tone]}`}
        >
          {value}
        </span>
      )}
      {active && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-clay-500" aria-hidden="true" />}
    </button>
  );
}

function InventoryTableSkeleton() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, index) => (
        <tr key={index}>
          <td className="py-3 pl-5 pr-3">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="mt-1.5 h-2.5 w-16" />
          </td>
          <td className="px-3 py-3">
            <Skeleton className="h-3.5 w-16" />
          </td>
          <td className="px-3 py-3">
            <Skeleton className="h-3.5 w-14" />
          </td>
          <td className="px-3 py-3">
            <Skeleton className="h-3.5 w-20" />
          </td>
          <td className="px-3 py-3">
            <Skeleton className="h-3.5 w-16" />
          </td>
          <td className="py-3 pl-3 pr-5">
            <Skeleton className="ml-auto h-4 w-24" />
          </td>
        </tr>
      ))}
    </>
  );
}

function pageNumbers(current: number, totalPages: number): (number | '…')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const candidates = new Set<number>([1, 2, totalPages - 1, totalPages, current - 1, current, current + 1]);
  const sorted = Array.from(candidates)
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  let previous = 0;
  for (const page of sorted) {
    if (previous !== 0 && page - previous > 1) out.push('…');
    out.push(page);
    previous = page;
  }
  return out;
}

function PaginationFooter({
  total,
  page,
  totalPages,
  onPageChange,
}: {
  total: number;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  if (totalPages <= 1) {
    return (
      <p className="text-[11px] text-forest-900/55">
        Showing {from}–{to} of {total} {total === 1 ? 'item' : 'items'}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[11px] text-forest-900/55">
        Showing {from}–{to} of {total} items
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-forest-900/10 bg-cream text-forest-900/50 transition hover:bg-forest-50 hover:text-forest-900 disabled:cursor-not-allowed disabled:opacity-40"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {pageNumbers(page, totalPages).map((value, index) =>
          value === '…' ? (
            <span key={`ellipsis-${index}`} className="px-1 text-xs text-forest-900/40">
              …
            </span>
          ) : (
            <button
              key={value}
              type="button"
              className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-semibold transition ${
                value === page
                  ? 'bg-clay-600 text-white shadow-sm'
                  : 'text-forest-900/70 hover:bg-forest-50 hover:text-forest-900'
              }`}
              onClick={() => onPageChange(value)}
              aria-label={`Page ${value}`}
              aria-current={value === page ? 'page' : undefined}
            >
              {value}
            </button>
          )
        )}
        <button
          type="button"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-forest-900/10 bg-cream text-forest-900/50 transition hover:bg-forest-50 hover:text-forest-900 disabled:cursor-not-allowed disabled:opacity-40"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function InventoryPage() {
  const { formatMoney } = useCurrency();
  const toast = useToast();
  const currentUser = useAppSelector((state) => state.auth.user);
  const canManage = currentUser ? MANAGER_ROLES.includes(currentUser.role) : false;

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [health, setHealth] = useState<StockHealth | ''>('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItemProfile | null>(null);
  const [recordingOn, setRecordingOn] = useState<InventoryItemProfile | null>(null);
  const [recordingPreset, setRecordingPreset] = useState<{ type: InventoryTransactionType; quantity: string } | null>(
    null
  );
  const [viewingHistory, setViewingHistory] = useState<InventoryItemProfile | null>(null);
  const [toDelete, setToDelete] = useState<InventoryItemProfile | null>(null);

  const debouncedSearch = useDebounce(search, 300);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, health, category]);

  const query: ListInventoryItemsQuery = {
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    category: category || undefined,
    health: health || undefined,
  };

  const { data, isError, isFetching, refetch } = useListInventoryItemQuery(query);
  const [deleteItem, { isLoading: deleting }] = useDeleteInventoryItemMutation();

  const summary = data?.summary ?? null;

  /** Unique categories present in the loaded result (plus the active filter),
   *  so the filter options never outlive the data the page already fetched. */
  const categoryOptions = useMemo(() => {
    const seen = new Set<string>();
    if (category) seen.add(category);
    for (const item of data?.items ?? []) {
      if (item.category) seen.add(item.category);
    }
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [data, category]);

  const filtersActive = Boolean(debouncedSearch || category || health);

  async function handleDelete() {
    if (!toDelete) return;
    try {
      await deleteItem(toDelete.id).unwrap();
      toast.success('Item deleted', `${toDelete.name} was removed together with its ledger.`);
      setToDelete(null);
    } catch {
      toast.error('Could not delete item', 'Deactivate it instead if it has history you want to keep.');
    }
  }

  function openCreate() {
    setEditingItem(null);
    setFormOpen(true);
  }

  function selectHealth(next: StockHealth | '') {
    setHealth(next);
    setPage(1);
  }

  const loading = isFetching && !data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory"
        description="Track stock levels, costs, and inventory movements."
        actions={
          canManage && (
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add item
            </button>
          )
        }
      />

      <div
        className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-forest-900/10 bg-forest-900/[0.08] shadow-card md:grid-cols-4"
        role="group"
        aria-label="Filter inventory by stock status"
      >
        <SummaryStat
          label="Total items"
          value={summary?.total ?? null}
          tone="slate"
          loading={loading}
          active={health === ''}
          onClick={() => selectHealth('')}
        />
        <SummaryStat
          label="In stock"
          value={summary?.inStock ?? null}
          tone="green"
          loading={loading}
          active={health === 'IN_STOCK'}
          onClick={() => selectHealth('IN_STOCK')}
        />
        <SummaryStat
          label="Low stock"
          value={summary?.lowStock ?? null}
          tone="amber"
          loading={loading}
          active={health === 'LOW_STOCK'}
          onClick={() => selectHealth('LOW_STOCK')}
        />
        <SummaryStat
          label="Out of stock"
          value={summary?.outOfStock ?? null}
          tone="red"
          loading={loading}
          active={health === 'OUT_OF_STOCK'}
          onClick={() => selectHealth('OUT_OF_STOCK')}
        />
      </div>

      <ReorderSuggestionsCard
        canManage={canManage}
        onRestock={(item, suggestedQuantity) => {
          setRecordingOn(item);
          setRecordingPreset({ type: 'PURCHASE', quantity: suggestedQuantity });
        }}
        onRetry={() => {
          void refetch();
        }}
      />

      <section className="overflow-hidden rounded-xl border border-forest-900/10 bg-cream shadow-card">
        <div className="flex flex-col gap-3 px-5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:min-w-[220px] sm:max-w-[320px] sm:flex-1">
            <input
              type="search"
              className="h-9 w-full rounded-lg border border-forest-900/10 bg-paper px-3 text-[13px] text-forest-950 outline-none transition placeholder:text-forest-900/40 hover:border-forest-900/20 focus:border-clay-500 focus:bg-cream focus:ring-2 focus:ring-clay-500/20"
              placeholder="Search name, SKU or category…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search inventory"
            />
          </div>
          <div className="relative w-full sm:w-[138px] sm:shrink-0">
            <select
              className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-forest-900/10 bg-paper pl-3 pr-8 text-[13px] font-medium text-forest-900 outline-none transition hover:border-forest-900/20 focus:border-clay-500 focus:ring-2 focus:ring-clay-500/20"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              {categoryOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-forest-900/60" />
          </div>
          <div className="relative w-full sm:w-[148px] sm:shrink-0">
            <select
              className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-forest-900/10 bg-paper pl-3 pr-8 text-[13px] font-medium text-forest-900 outline-none transition hover:border-forest-900/20 focus:border-clay-500 focus:ring-2 focus:ring-clay-500/20"
              value={health}
              onChange={(event) => setHealth(event.target.value as StockHealth | '')}
              aria-label="Filter by stock status"
            >
              <option value="">All stock levels</option>
              {(Object.keys(STOCK_HEALTH_LABELS) as StockHealth[]).map((state) => (
                <option key={state} value={state}>
                  {STOCK_HEALTH_LABELS[state]}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-forest-900/60" />
          </div>
        </div>

        {isError ? (
          <div className="flex flex-col items-center gap-3 border-t border-forest-900/[0.08] py-16 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <XCircle className="h-5 w-5" />
            </span>
            <p className="text-sm text-forest-900/55">Could not load inventory.</p>
            <button type="button" className="btn-secondary" onClick={() => refetch()}>
              <RotateCw className="h-4 w-4" />
              Retry
            </button>
          </div>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[880px] table-auto text-left">
              <thead>
                <tr>
                  <th className={`${TH_BASE} w-[200px] !pl-5`}>Item</th>
                  <th className={`${TH_BASE} w-[120px]`}>Category</th>
                  <th className={`${TH_BASE} w-[112px]`}>Stock</th>
                  <th className={`${TH_BASE} w-[148px]`}>Cost</th>
                  <th className={TH_BASE}>Status</th>
                  <th className={`${TH_BASE} w-[140px] !pr-5 !text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-forest-900/[0.08]">
                {loading ? (
                  <InventoryTableSkeleton />
                ) : data && data.items.length > 0 ? (
                  data.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pl-5 pr-3 align-middle">
                        <p className="text-[13px] font-bold leading-snug tracking-tight text-forest-950">
                          {item.name}
                        </p>
                        {item.sku ? (
                          <p className="mt-0.5 font-mono text-[10.5px] leading-4 text-forest-900/50">{item.sku}</p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 align-middle">
                        {item.category ? (
                          <span className="text-[13px] text-forest-900/80">{item.category}</span>
                        ) : (
                          <span className="text-forest-900/35">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <p className="text-[14px] font-bold leading-snug tabular-nums text-forest-950">
                          {item.quantity}
                          <span className="ml-1 text-[11px] font-medium text-forest-900/55">
                            {STOCK_UNIT_LABELS[item.unit]}
                          </span>
                        </p>
                        {!item.isActive && (
                          <p className="mt-0.5 text-[10.5px] font-medium text-forest-900/45">inactive</p>
                        )}
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <span className="text-[13px] tabular-nums text-forest-900/80">
                          {formatMoney(item.costPrice)}
                        </span>{' '}
                        <span className="text-[11px] text-forest-900/50">/ {STOCK_UNIT_LABELS[item.unit]}</span>
                      </td>
                      <td className="px-3 py-3 align-middle">
                        <span
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${STOCK_HEALTH_TEXT[item.health]}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${STOCK_HEALTH_DOT[item.health]}`}
                            aria-hidden="true"
                          />
                          {STOCK_HEALTH_LABELS[item.health]}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5 align-middle">
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => setViewingHistory(item)}
                            className="rounded-lg p-1.5 text-forest-900/40 transition hover:bg-forest-50 hover:text-forest-800"
                            title="View ledger"
                            aria-label={`View ledger for ${item.name}`}
                          >
                            <History className="h-4 w-4" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => setRecordingOn(item)}
                                className="rounded-lg p-1.5 text-forest-900/40 transition hover:bg-forest-50 hover:text-forest-800"
                                title="Record movement"
                                aria-label={`Record movement for ${item.name}`}
                              >
                                <Boxes className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => { setEditingItem(item); setFormOpen(true); }}
                                className="rounded-lg p-1.5 text-forest-900/40 transition hover:bg-forest-50 hover:text-forest-800"
                                title="Edit item"
                                aria-label={`Edit ${item.name}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setToDelete(item)}
                                className="rounded-lg p-1.5 text-forest-900/40 transition hover:bg-red-50 hover:text-red-600"
                                title="Delete item"
                                aria-label={`Delete ${item.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon={<Boxes className="h-6 w-6" />}
                        title={filtersActive ? 'No items found' : 'No inventory items'}
                        description={
                          filtersActive
                            ? 'Try adjusting your search or filters.'
                            : 'Add your first inventory item to start tracking stock.'
                        }
                        action={
                          !filtersActive && canManage ? (
                            <button type="button" className="btn-secondary" onClick={openCreate}>
                              <Plus className="h-4 w-4" />
                              Add item
                            </button>
                          ) : undefined
                        }
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > 0 && (
          <div className="border-t border-forest-900/[0.08] px-5 py-3.5">
            <PaginationFooter
              total={data.total}
              page={data.page}
              totalPages={data.totalPages}
              onPageChange={setPage}
            />
          </div>
        )}
        {isFetching && data && (
          <div className="flex justify-center border-t border-forest-900/[0.08] py-3">
            <Spinner className="h-4 w-4 text-forest-900/40" />
          </div>
        )}
      </section>

      <ItemFormModal open={formOpen} item={editingItem} onClose={() => setFormOpen(false)} />
      <TransactionModal
        open={recordingOn !== null}
        item={recordingOn}
        presetType={recordingPreset?.type}
        presetQuantity={recordingPreset?.quantity}
        onClose={() => {
          setRecordingOn(null);
          setRecordingPreset(null);
        }}
      />
      <TransactionsModal open={viewingHistory !== null} item={viewingHistory} onClose={() => setViewingHistory(null)} />

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete inventory item"
        message={
          toDelete
            ? `Delete "${toDelete.name}"? Its entire movement ledger will be removed too.`
            : ''
        }
        confirmLabel="Delete"
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
