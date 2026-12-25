import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { BarChart3, CreditCard, Download, ReceiptText, RotateCw, TrendingUp } from 'lucide-react';
import type {
  OrderAnalyticsReport,
  OrderStatus,
  SalesByDayItem,
  SalesReport,
} from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  useGetOrderAnalyticsReportQuery,
  useGetPaymentMethodsReportQuery,
  useGetSalesReportQuery,
  useGetTopSellingItemsQuery,
} from '@/store/api/analyticsApi';
import { ORDER_STATUS_LABELS, ORDER_TYPE_LABELS } from '@/constants/order';
import { PAYMENT_METHOD_LABELS } from '@/constants/payment';
import { useCurrency } from '@/hooks/useCurrency';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Formats a UTC day bucket (`YYYY-MM-DD`) without shifting it through the browser timezone. */
function formatDayLabel(dateStr: string, includeYear = true): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const label = `${day} ${MONTHS[month - 1] ?? month}`;
  return includeYear ? `${label} ${year}` : label;
}

const STATUS_DOT_CLASS: Record<OrderStatus, string> = {
  PENDING: 'bg-slate-400',
  CONFIRMED: 'bg-sky-500',
  PREPARING: 'bg-amber-500',
  READY: 'bg-forest-500',
  SERVED: 'bg-sky-500',
  COMPLETED: 'bg-forest-500',
  CANCELLED: 'bg-red-500',
};

function utcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDaysUtc(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  return utcDateString(new Date(Date.UTC(year, month - 1, day + days)));
}

function exportSalesCsv(items: SalesReport['items'], from: string, to: string) {
  const header = 'Date,Orders,Revenue,Average Order Value';
  const rows = items.map((item) => [item.date, item.orders, item.revenue, item.averageOrderValue].join(','));
  const blob = new Blob([`${header}\n${rows.join('\n')}\n`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sales-report-${from}-to-${to}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

const PRESETS = [
  { label: 'Last 7 days', days: 6 },
  { label: 'Last 30 days', days: 29 },
  { label: 'Last 90 days', days: 89 },
];

interface ReportCardProps {
  title: string;
  icon: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

function ReportCard({ title, icon, aside, className = '', children }: ReportCardProps) {
  return (
    <section
      className={`overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
        <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight text-slate-900">
          <span className="text-clay-500" aria-hidden="true">
            {icon}
          </span>
          {title}
        </h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 px-4 pb-4 pt-1 sm:px-5">
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-5 w-2/3" />
    </div>
  );
}

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <p className="text-sm text-slate-500">{message}</p>
      <button type="button" className="btn-secondary !px-3 !py-1.5 text-xs" onClick={onRetry}>
        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
        Retry
      </button>
    </div>
  );
}

function TotalTag({ amount }: { amount: string }) {
  const { formatMoney } = useCurrency();
  return (
    <p className="text-xs text-slate-500">
      <span className="font-semibold text-slate-800">{formatMoney(amount)}</span> total
    </p>
  );
}

function SalesBarChart({ items }: { items: SalesByDayItem[] }) {
  const { formatMoney } = useCurrency();
  const max = items.reduce((highest, item) => Math.max(highest, Number(item.revenue)), 0);
  const labelStep = Math.max(1, Math.ceil(items.length / 8));

  return (
    <div className="px-4 pb-4 pt-1 sm:px-5">
      <div className="relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-36 sm:h-44" aria-hidden="true">
          {[0, 1, 2, 3].map((line) => (
            <div
              key={line}
              className="absolute inset-x-0 border-t border-slate-100"
              style={{ top: `${line * 33.3333}%` }}
            />
          ))}
        </div>
        <div
          className="relative flex h-36 items-end gap-1 sm:h-44 sm:gap-2"
          role="img"
          aria-label={`Daily sales bar chart. Highest day: ${formatMoney(max)}.`}
        >
          {items.map((item) => {
            const value = Number(item.revenue);
            const heightPct = value > 0 && max > 0 ? Math.max((value / max) * 100, 2) : 0;
            return (
              <div key={item.date} className="flex h-full flex-1 items-end justify-center">
                <div
                  className={`w-full max-w-[26px] rounded-t transition-colors ${
                    value > 0 ? 'bg-forest-600 hover:bg-forest-700' : 'bg-slate-300'
                  }`}
                  style={{ height: value > 0 ? `${heightPct}%` : '2px' }}
                  title={`${formatDayLabel(item.date)}: ${formatMoney(item.revenue)} · ${item.orders} ${
                    item.orders === 1 ? 'order' : 'orders'
                  }`}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex gap-1 sm:gap-2" aria-hidden="true">
          {items.map((item, index) => (
            <div
              key={item.date}
              className="flex-1 whitespace-nowrap text-center text-[11px] text-slate-500"
            >
              {index % labelStep === 0 ? formatDayLabel(item.date, false) : ''}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function breakdownTotal(report: OrderAnalyticsReport): number {
  return report.types.reduce((sum, type) => sum + Number(type.revenue), 0);
}

export function ReportsPage() {
  const { formatMoney } = useCurrency();
  const [from, setFrom] = useState(() => addDaysUtc(utcDateString(new Date()), -6));
  const [to, setTo] = useState(() => utcDateString(new Date()));
  const [limit, setLimit] = useState(10);

  const validRange = from && to && from <= to;
  const range = useMemo(
    () =>
      validRange
        ? { from: `${from}T00:00:00.000Z`, to: `${addDaysUtc(to, 1)}T00:00:00.000Z` }
        : null,
    [from, to, validRange],
  );

  const {
    data: sales,
    isError: salesError,
    refetch: refetchSales,
  } = useGetSalesReportQuery(range ?? skipToken);
  const {
    data: topItems,
    isError: topError,
    refetch: refetchTopItems,
  } = useGetTopSellingItemsQuery(range ? { ...range, limit } : skipToken);
  const {
    data: payments,
    isError: paymentsError,
    refetch: refetchPayments,
  } = useGetPaymentMethodsReportQuery(range ?? skipToken);
  const {
    data: breakdown,
    isError: breakdownError,
    refetch: refetchBreakdown,
  } = useGetOrderAnalyticsReportQuery(range ?? skipToken);

  const totals = useMemo(() => {
    const items = sales?.items ?? [];
    const revenue = items.reduce((sum, item) => sum + Number(item.revenue), 0);
    const orders = items.reduce((sum, item) => sum + item.orders, 0);
    return { revenue, orders, average: orders > 0 ? revenue / orders : 0 };
  }, [sales]);

  const handlePreset = useCallback((days: number) => {
    const toDate = utcDateString(new Date());
    setTo(toDate);
    setFrom(addDaysUtc(toDate, -days));
  }, []);

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Sales, top items, payment methods and order mix over a date range (UTC day buckets)."
        actions={
          sales && sales.items.length > 0 ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => exportSalesCsv(sales.items, from, to)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </button>
          ) : undefined
        }
      />

      <section className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div>
            <label
              htmlFor="report-from"
              className="mb-1 block text-xs font-medium text-slate-500"
            >
              From
            </label>
            <input
              id="report-from"
              type="date"
              className="input w-auto py-2"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value)}
              aria-label="Report start date"
            />
          </div>
          <div>
            <label htmlFor="report-to" className="mb-1 block text-xs font-medium text-slate-500">
              To
            </label>
            <input
              id="report-to"
              type="date"
              className="input w-auto py-2"
              value={to}
              min={from}
              onChange={(event) => setTo(event.target.value)}
              aria-label="Report end date"
            />
          </div>
          <div>
            <label
              htmlFor="report-limit"
              className="mb-1 block text-xs font-medium text-slate-500"
            >
              Top items
            </label>
            <select
              id="report-limit"
              className="input w-auto py-2"
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
              aria-label="Number of top items"
            >
              {[5, 10, 25, 50].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <span className="hidden text-xs text-slate-500 sm:inline">Quick range</span>
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="rounded-lg border border-forest-900/15 bg-cream px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:border-clay-300 hover:text-clay-700"
                onClick={() => handlePreset(preset.days)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        {!validRange && <p className="mt-3 text-sm text-red-600">“From” must be on or before “To”.</p>}
      </section>

      {validRange ? (
        <>
          <section className="mt-4 grid divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-4 py-4 sm:px-5">
              <p className="text-xs text-slate-500">Total sales</p>
              {sales ? (
                <p className="mt-1 text-xl font-bold tracking-tight text-forest-800">
                  {formatMoney(totals.revenue)}
                </p>
              ) : salesError ? (
                <p className="mt-1 text-xl font-bold text-slate-400">—</p>
              ) : (
                <Skeleton className="mt-1.5 h-7 w-32" />
              )}
            </div>
            <div className="px-4 py-4 sm:px-5">
              <p className="text-xs text-slate-500">Orders in sales</p>
              {sales ? (
                <p className="mt-1 text-xl font-bold tracking-tight text-forest-800">
                  {totals.orders}
                </p>
              ) : salesError ? (
                <p className="mt-1 text-xl font-bold text-slate-400">—</p>
              ) : (
                <Skeleton className="mt-1.5 h-7 w-16" />
              )}
            </div>
            <div className="px-4 py-4 sm:px-5">
              <p className="text-xs text-slate-500">Average order</p>
              {sales ? (
                <p className="mt-1 text-xl font-bold tracking-tight text-forest-800">
                  {formatMoney(totals.average)}
                </p>
              ) : salesError ? (
                <p className="mt-1 text-xl font-bold text-slate-400">—</p>
              ) : (
                <Skeleton className="mt-1.5 h-7 w-32" />
              )}
            </div>
          </section>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <ReportCard
              className="min-w-0 lg:col-span-2"
              title="Sales by day"
              icon={<TrendingUp className="h-4 w-4" />}
              aside={
                sales ? (
                  <p className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-800">
                      {formatMoney(totals.revenue)}
                    </span>{' '}
                    total · {totals.orders} orders · avg{' '}
                    <span className="font-semibold text-slate-800">
                      {formatMoney(totals.average)}
                    </span>
                  </p>
                ) : undefined
              }
            >
              {salesError ? (
                <SectionError message="Could not load sales." onRetry={() => refetchSales()} />
              ) : !sales ? (
                <div className="space-y-3 px-4 pb-4 pt-1 sm:px-5">
                  <Skeleton className="h-40 w-full" />
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-5 w-3/4" />
                </div>
              ) : sales.items.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={<TrendingUp className="h-6 w-6" />}
                    title="No sales in this range"
                    description="Completed orders within the selected dates appear here."
                  />
                </div>
              ) : (
                <>
                  <SalesBarChart items={sales.items} />
                  <div className="scroll-x border-t border-slate-100">
                    <table className="w-full min-w-[480px] text-left text-sm">
                      <thead>
                        <tr>
                          <th scope="col" className="px-4 py-2.5 font-semibold sm:px-5">
                            Date
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-2.5 text-right font-semibold sm:px-5"
                          >
                            Orders
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-2.5 text-right font-semibold sm:px-5"
                          >
                            Revenue
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-2.5 text-right font-semibold sm:px-5"
                          >
                            Avg order
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sales.items.map((item) => (
                          <tr key={item.date}>
                            <td className="whitespace-nowrap px-4 py-2 text-slate-700 sm:px-5">
                              {formatDayLabel(item.date)}
                            </td>
                            <td className="px-4 py-2 text-right tabular-nums text-slate-600 sm:px-5">
                              {item.orders}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2 text-right font-semibold text-slate-900 sm:px-5">
                              {formatMoney(item.revenue)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-2 text-right text-slate-600 sm:px-5">
                              {formatMoney(item.averageOrderValue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </ReportCard>

            <ReportCard
              className="min-w-0"
              title="Top selling items"
              icon={<BarChart3 className="h-4 w-4" />}
            >
              {topError ? (
                <SectionError
                  message="Could not load top selling items."
                  onRetry={() => refetchTopItems()}
                />
              ) : !topItems ? (
                <ListSkeleton />
              ) : topItems.items.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={<BarChart3 className="h-6 w-6" />}
                    title="No items sold"
                    description="Completed orders within the selected dates are needed."
                  />
                </div>
              ) : (
                <ol className="divide-y divide-slate-100">
                  {topItems.items.map((item, index) => (
                    <li key={item.menuItemId}>
                      <div className="flex items-start justify-between gap-3 px-4 py-2.5 sm:px-5">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="w-4 shrink-0 pt-0.5 text-sm font-semibold text-clay-600">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {item.quantity} sold · {item.orders} order
                              {item.orders === 1 ? '' : 's'}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-slate-900">
                          {formatMoney(item.revenue)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </ReportCard>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <ReportCard
              className="min-w-0"
              title="Payment methods"
              icon={<CreditCard className="h-4 w-4" />}
              aside={payments ? <TotalTag amount={payments.total} /> : undefined}
            >
              {paymentsError ? (
                <SectionError
                  message="Could not load payment methods."
                  onRetry={() => refetchPayments()}
                />
              ) : !payments ? (
                <ListSkeleton />
              ) : payments.items.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={<CreditCard className="h-6 w-6" />}
                    title="No payments recorded"
                    description="Payments within the selected dates appear here (net of refunds)."
                  />
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {payments.items.map((item) => (
                    <li key={item.method}>
                      <div className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                        <span className="pt-0.5 text-sm text-slate-700">
                          {PAYMENT_METHOD_LABELS[item.method]}
                        </span>
                        <div className="text-right">
                          <p className="text-sm font-semibold text-slate-900">
                            {formatMoney(item.amount)}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {item.count} payment{item.count === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </ReportCard>

            <ReportCard
              className="min-w-0 lg:col-span-2"
              title="Order mix"
              icon={<ReceiptText className="h-4 w-4" />}
              aside={
                breakdown ? <TotalTag amount={String(breakdownTotal(breakdown))} /> : undefined
              }
            >
              {breakdownError ? (
                <SectionError message="Could not load order mix." onRetry={() => refetchBreakdown()} />
              ) : !breakdown ? (
                <ListSkeleton />
              ) : breakdown.statuses.length === 0 && breakdown.types.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    icon={<ReceiptText className="h-6 w-6" />}
                    title="No orders in this range"
                    description="Orders within the selected dates appear here."
                  />
                </div>
              ) : (
                <div className="grid sm:grid-cols-2">
                  <div className="border-b border-slate-100 p-4 sm:border-b-0 sm:border-r sm:border-slate-100 sm:p-5">
                    <h3 className="mb-1 text-xs font-medium text-slate-500">By status</h3>
                    <ul className="divide-y divide-slate-100">
                      {breakdown.statuses.map((row) => (
                        <li key={row.status}>
                          <div className="flex items-center justify-between gap-3 py-2.5">
                            <span className="inline-flex items-center gap-2 text-sm text-slate-700">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  STATUS_DOT_CLASS[row.status]
                                }`}
                                aria-hidden="true"
                              />
                              {ORDER_STATUS_LABELS[row.status]}
                            </span>
                            <span className="text-sm font-semibold text-slate-900">
                              {row.count}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 sm:p-5">
                    <h3 className="mb-1 text-xs font-medium text-slate-500">By type</h3>
                    <ul className="divide-y divide-slate-100">
                      {breakdown.types.map((row) => (
                        <li key={row.type}>
                          <div className="flex items-center justify-between gap-3 py-2.5">
                            <span className="text-sm text-slate-700">
                              {ORDER_TYPE_LABELS[row.type]}
                            </span>
                            <div className="text-right">
                              <p className="text-sm font-semibold text-slate-900">
                                {row.count} orders
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {formatMoney(row.revenue)}
                              </p>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </ReportCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
