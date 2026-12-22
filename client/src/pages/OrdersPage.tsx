import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { ListOrdersQuery, OrderStatus, OrderType, PaymentStatus } from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { OrderDetailModal } from '@/components/orders/OrderDetailModal';
import { useListOrdersQuery } from '@/store/api/orderApi';
import { useDebounce } from '@/hooks/useDebounce';
import { useCurrency } from '@/hooks/useCurrency';
import {
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/constants/order';

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 20;

type DateRange = 'ALL' | 'TODAY' | '7D' | '30D';

const DATE_RANGE_OPTIONS: { value: DateRange; label: string }[] = [
  { value: 'ALL', label: 'Date Range' },
  { value: 'TODAY', label: 'Today' },
  { value: '7D', label: 'Last 7 Days' },
  { value: '30D', label: 'Last 30 Days' },
];

const ORDER_TYPE_ICON: Record<OrderType, LucideIcon> = {
  DINE_IN: UtensilsCrossed,
  TAKEAWAY: ShoppingBag,
  DELIVERY: Truck,
};

const STATUS_DOT: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-500',
  CONFIRMED: 'bg-sky-500',
  PREPARING: 'bg-clay-500',
  READY: 'bg-forest-500',
  SERVED: 'bg-sky-500',
  COMPLETED: 'bg-emerald-500',
  CANCELLED: 'bg-red-500',
};

const PAYMENT_ICON: Record<PaymentStatus, LucideIcon> = {
  UNPAID: CreditCard,
  PARTIAL: CreditCard,
  PAID: Wallet,
  REFUNDED: RotateCcw,
};

const PAYMENT_TONE: Record<PaymentStatus, string> = {
  UNPAID: 'text-clay-700',
  PARTIAL: 'text-amber-700',
  PAID: 'text-emerald-700',
  REFUNDED: 'text-slate-500',
};

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function isInRange(iso: string, range: DateRange): boolean {
  if (range === 'ALL') return true;
  const created = new Date(iso).getTime();
  if (Number.isNaN(created)) return false;
  const today = startOfDay(new Date());
  if (range === 'TODAY') return created >= today;
  const days = range === '7D' ? 7 : 30;
  return created >= today - (days - 1) * 24 * 60 * 60 * 1000;
}

function FilterSelect({
  icon: Icon,
  value,
  onChange,
  label,
  children,
}: {
  icon: LucideIcon;
  value: string;
  onChange: (value: string) => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="relative w-full sm:w-[150px] sm:shrink-0">
      <Icon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-forest-900/15 bg-cream pl-8 pr-8 text-sm text-forest-950 shadow-sm outline-none transition hover:border-forest-900/25 focus:border-clay-500 focus:ring-2 focus:ring-clay-500/20 sm:w-full"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

export function OrdersPage() {
  const { formatMoney } = useCurrency();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [orderType, setOrderType] = useState<OrderType | ''>('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | ''>('');
  const [dateRange, setDateRange] = useState<DateRange>('ALL');
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const debouncedSearch = useDebounce(search, 300);

  useEffect(() => {
    const orderId = searchParams.get('order');
    if (orderId) {
      setActiveId(orderId);
      searchParams.delete('order');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    setPage(1);
  }, [status, orderType, paymentStatus, dateRange, pageSize, debouncedSearch]);

  const query: ListOrdersQuery = {
    page,
    limit: pageSize,
    status: status || undefined,
    orderType: orderType || undefined,
    paymentStatus: paymentStatus || undefined,
    search: debouncedSearch || undefined,
  };

  const { data, isFetching, refetch } = useListOrdersQuery(query);

  const visibleOrders = useMemo(
    () => (data?.items ?? []).filter((order) => isInRange(order.createdAt, dateRange)),
    [data?.items, dateRange],
  );

  const totalCount = dateRange === 'ALL' ? (data?.total ?? 0) : visibleOrders.length;
  const rangeStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, rangeStart + Math.max(0, visibleOrders.length - 1));

  return (
    <div>
      <PageHeader
        title="Orders"
        description="Point of sale — create, manage and fulfil customer orders."
      />

      <section className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-card sm:p-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-nowrap lg:items-center">
          <div className="relative w-full lg:min-w-[150px] lg:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className="input h-10 pl-9"
              placeholder="Search by Order ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search by Order ID"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-nowrap lg:items-center">
            <FilterSelect
              icon={UtensilsCrossed}
              label="Order type"
              value={orderType}
              onChange={(value) => setOrderType(value as OrderType | '')}
            >
              <option value="">All Types</option>
              {(['DINE_IN', 'TAKEAWAY', 'DELIVERY'] as OrderType[]).map((candidate) => (
                <option key={candidate} value={candidate}>
                  {ORDER_TYPE_LABELS[candidate]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              icon={ClipboardList}
              label="Order status"
              value={status}
              onChange={(value) => setStatus(value as OrderStatus | '')}
            >
              <option value="">All Status</option>
              {(
                [
                  'PENDING',
                  'CONFIRMED',
                  'PREPARING',
                  'READY',
                  'SERVED',
                  'COMPLETED',
                  'CANCELLED',
                ] as OrderStatus[]
              ).map((candidate) => (
                <option key={candidate} value={candidate}>
                  {ORDER_STATUS_LABELS[candidate]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              icon={Wallet}
              label="Payment status"
              value={paymentStatus}
              onChange={(value) => setPaymentStatus(value as PaymentStatus | '')}
            >
              <option value="">All Payments</option>
              {(['UNPAID', 'PARTIAL', 'PAID', 'REFUNDED'] as PaymentStatus[]).map((candidate) => (
                <option key={candidate} value={candidate}>
                  {PAYMENT_STATUS_LABELS[candidate]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              icon={Calendar}
              label="Date range"
              value={dateRange}
              onChange={(value) => setDateRange(value as DateRange)}
            >
              {DATE_RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </FilterSelect>
          </div>

          <button
            type="button"
            className="btn-primary h-10 shrink-0 px-4 lg:ml-auto"
            onClick={refetch}
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </section>

      <div className="mt-4">
        {isFetching && !data ? (
          <Card>
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-12" />
              ))}
            </div>
          </Card>
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-8 w-8" />}
            title="No orders found"
            description="Try widening your filters, or place an order from Point of Sale."
          />
        ) : (
          <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
            <div className="scroll-x">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="px-4 py-3 font-semibold">Order</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Payment</th>
                    <th className="px-4 py-3 font-semibold">Seat</th>
                    <th className="px-4 py-3 font-semibold">Items</th>
                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                    <th className="px-4 py-3 font-semibold">Created</th>
                    <th className="px-4 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleOrders.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                        No orders match the selected date range.
                      </td>
                    </tr>
                  ) : (
                    visibleOrders.map((order) => {
                      const TypeIcon = ORDER_TYPE_ICON[order.orderType];
                      const PaymentIcon = PAYMENT_ICON[order.paymentStatus];
                      return (
                        <tr
                          key={order.id}
                          className="text-slate-700 transition-colors duration-100 hover:bg-clay-50/40"
                        >
                          <td className="whitespace-nowrap px-4 py-3.5 font-semibold tracking-tight text-slate-900">
                            {order.orderNumber}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span className="inline-flex items-center gap-2 text-slate-600">
                              <TypeIcon className="h-4 w-4 text-slate-400" />
                              {ORDER_TYPE_LABELS[order.orderType]}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span className="inline-flex items-center gap-2 text-slate-700">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[order.status]}`}
                              />
                              {ORDER_STATUS_LABELS[order.status]}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <span
                              className={`inline-flex items-center gap-2 ${PAYMENT_TONE[order.paymentStatus]}`}
                            >
                              <PaymentIcon className="h-4 w-4" />
                              {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                            {order.orderType === 'DINE_IN' && order.tableNumber !== null
                              ? `Table ${String(order.tableNumber).padStart(2, '0')}`
                              : (order.customerName ?? '—')}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-slate-600">
                            {order.items.length}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-900">
                            {formatMoney(order.grandTotal)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                            {new Date(order.createdAt).toLocaleString(undefined, {
                              month: 'short',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            <button
                              type="button"
                              className="rounded-lg border border-slate-200 p-2 text-slate-500 transition-colors hover:border-clay-300 hover:bg-clay-50 hover:text-clay-700"
                              onClick={() => setActiveId(order.id)}
                              aria-label={`View order ${order.orderNumber}`}
                              title="View order"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {data && (
              <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3.5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                <p>
                  Showing {rangeStart}–{rangeEnd} of {totalCount}{' '}
                  {totalCount === 1 ? 'order' : 'orders'}
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2">
                    <span>Rows per page:</span>
                    <span className="relative inline-flex items-center">
                      <select
                        aria-label="Rows per page"
                        value={pageSize}
                        onChange={(event) => setPageSize(Number(event.target.value))}
                        className="h-8 cursor-pointer appearance-none rounded-lg border border-slate-200 bg-cream pl-2.5 pr-7 text-xs font-medium text-slate-700 outline-none transition hover:border-forest-900/25 focus:border-clay-500 focus:ring-2 focus:ring-clay-500/20"
                      >
                        {PAGE_SIZE_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400" />
                    </span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:border-forest-900/25 hover:bg-forest-50 disabled:cursor-not-allowed disabled:opacity-40"
                      onClick={() => setPage(page - 1)}
                      disabled={page <= 1}
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span
                      className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-clay-500 px-2 text-xs font-semibold text-white"
                      aria-current="page"
                    >
                      {page}
                    </span>
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:border-forest-900/25 hover:bg-forest-50 disabled:cursor-not-allowed disabled:opacity-40"
                      onClick={() => setPage(page + 1)}
                      disabled={page >= Math.max(1, data.totalPages)}
                      aria-label="Next page"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <span className="ml-1">of {Math.max(1, data.totalPages)}</span>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      <OrderDetailModal orderId={activeId} onClose={() => setActiveId(null)} />
    </div>
  );
}
