import {
  BarChart3,
  Boxes,
  CalendarDays,
  CreditCard,
  DollarSign,
  LayoutGrid,
  ReceiptText,
  RefreshCw,
  RotateCw,
  TrendingUp,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type {
  DashboardSummary,
  PaymentMethodReport,
  Permission,
  SalesReport,
} from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import {
  useGetDashboardSummaryQuery,
  useGetPaymentMethodsReportQuery,
  useGetSalesReportQuery,
  useGetTopSellingItemsQuery,
} from '@/store/api/analyticsApi';
import { usePermissions } from '@/hooks/usePermissions';
import { PAYMENT_METHOD_LABELS } from '@/constants/payment';
import { useCurrency } from '@/hooks/useCurrency';

function Metric({
  label,
  value,
  hint,
  accent = 'default',
  icon,
  featured = false,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: 'default' | 'positive' | 'negative';
  icon?: ReactNode;
  featured?: boolean;
}) {
  if (featured) {
    return (
      <div className="theme-panel rounded-2xl border border-forest-900/30 bg-forest-800 p-4 text-white shadow-card sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="min-h-[1.25rem] text-[13px] font-medium leading-[1.45] text-forest-100">
            {label}
          </p>
          {icon && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-clay-100">
              {icon}
            </span>
          )}
        </div>
        <p className="mt-2 text-2xl font-bold leading-none tracking-[-0.02em] text-white">
          {value}
        </p>
        {hint && <p className="mt-1.5 text-xs text-forest-200">{hint}</p>}
      </div>
    );
  }

  const negative = accent === 'negative';
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card transition hover:border-slate-300/70 hover:shadow-lifted sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="min-h-[1.25rem] text-[13px] font-medium leading-[1.45] text-slate-600">
          {label}
        </p>
        {icon && (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              negative ? 'bg-red-50 text-red-600' : 'bg-clay-50 text-clay-600'
            }`}
          >
            {icon}
          </span>
        )}
      </div>
      <p
        className={`mt-2 text-2xl font-bold leading-none tracking-[-0.02em] ${
          negative ? 'text-red-600' : 'text-slate-900'
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function MetricSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card sm:p-5">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-3 h-8 w-28" />
      <Skeleton className="mt-2 h-3 w-20" />
    </div>
  );
}

function PanelSkeleton({
  className = '',
  bodyClass = 'h-36',
}: {
  className?: string;
  bodyClass?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card sm:p-5 ${className}`}
    >
      <Skeleton className="h-4 w-32" />
      <Skeleton className={`mt-4 w-full ${bodyClass}`} />
    </div>
  );
}

interface CardProps {
  title: string;
  icon: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

function DashboardCard({ title, icon, aside, className = '', children }: CardProps) {
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card ${className}`}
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

function SalesBars({ items }: { items: SalesReport['items'] }) {
  const { formatMoney } = useCurrency();
  const max = Math.max(...items.map((item) => Number(item.revenue)), 0);
  return (
    <div>
      <div className="flex h-44 items-end gap-1 border-b border-slate-100 sm:gap-2">
        {items.map((item) => {
          const value = Number(item.revenue);
          const isTop = max > 0 && value === max;
          // Leave headroom above the tallest bar for its value label.
          const height = max > 0 ? Math.max((value / max) * 88, 2.5) : 2.5;
          return (
            <div
              key={item.date}
              className="group flex h-full flex-1 flex-col items-center justify-end"
              title={`${item.date} — ${item.orders} order${item.orders === 1 ? '' : 's'} · ${formatMoney(item.revenue)}`}
            >
              {value > 0 && (
                <span
                  className={`mb-1.5 hidden whitespace-nowrap text-[11px] font-semibold sm:block ${
                    isTop ? 'text-clay-600' : 'text-slate-500'
                  }`}
                >
                  {formatMoney(item.revenue)}
                </span>
              )}
              <div
                className={`w-8 max-w-full rounded-t-md transition-all duration-300 group-hover:opacity-80 sm:w-12 ${
                  isTop ? 'bg-clay-500' : 'bg-forest-200'
                }`}
                style={{ height: `${height}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1 sm:gap-2">
        {items.map((item) => (
          <span key={item.date} className="flex-1 text-center text-[10px] text-slate-400">
            {item.date.slice(5)}
          </span>
        ))}
      </div>
    </div>
  );
}

function TablesSummary({ summary }: { summary: DashboardSummary }) {
  const { total, available, reserved, occupied, cleaning } = summary.tables;
  const segments = [
    { label: 'Available', value: available, stroke: 'text-forest-500', swatch: 'bg-forest-500' },
    { label: 'Reserved', value: reserved, stroke: 'text-sky-500', swatch: 'bg-sky-500' },
    { label: 'Occupied', value: occupied, stroke: 'text-amber-500', swatch: 'bg-amber-500' },
    { label: 'Cleaning', value: cleaning, stroke: 'text-slate-300', swatch: 'bg-slate-300' },
  ];
  const circumference = 2 * Math.PI * 46;
  let cursor = 0;
  const arcs = segments.map((segment) => {
    const length = total > 0 ? (segment.value / total) * circumference : 0;
    const arc = { ...segment, length, offset: cursor };
    cursor += length;
    return arc;
  });

  return (
    <>
      <div className="flex justify-center">
        <div className="relative h-36 w-36">
          <svg
            viewBox="0 0 120 120"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label={`Tables: ${available} available, ${reserved} reserved, ${occupied} occupied, ${cleaning} cleaning out of ${total}.`}
          >
            <circle
              cx="60"
              cy="60"
              r="46"
              fill="none"
              strokeWidth="12"
              className="text-slate-100"
              stroke="currentColor"
            />
            {arcs.map((arc) =>
              arc.length > 0 ? (
                <circle
                  key={arc.label}
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  strokeWidth="12"
                  stroke="currentColor"
                  strokeDasharray={`${arc.length} ${circumference - arc.length}`}
                  strokeDashoffset={-arc.offset}
                  className={arc.stroke}
                />
              ) : null,
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold leading-none text-slate-900">{available}</span>
            <span className="mt-1 text-xs text-slate-500">of {total} free</span>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5">
        {segments.map((segment) => (
          <div key={segment.label} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-2 text-slate-600">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${segment.swatch}`}
                aria-hidden="true"
              />
              {segment.label}
            </span>
            <span className="font-semibold text-slate-800">{segment.value}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {available} of {total} tables available right now.
      </p>
    </>
  );
}

function PaymentRows({ report }: { report: PaymentMethodReport }) {
  const { formatMoney } = useCurrency();
  if (report.items.length === 0) {
    return (
      <div className="p-4">
        <EmptyState
          icon={<CreditCard className="h-6 w-6" />}
          title="No payments recorded"
          description="Payments received in the selected window appear here."
        />
      </div>
    );
  }
  return (
    <ul className="divide-y divide-slate-100">
      {report.items.map((item) => (
        <li key={item.method}>
          <div className="flex items-start justify-between gap-3 px-4 py-2.5 sm:px-5">
            <span className="pt-0.5 text-sm text-slate-700">
              {PAYMENT_METHOD_LABELS[item.method]}
            </span>
            <div className="text-right">
              <p className="text-sm font-semibold text-slate-900">{formatMoney(item.amount)}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                {item.count} payment{item.count === 1 ? '' : 's'}
              </p>
            </div>
          </div>
        </li>
      ))}
      <li>
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <span className="text-sm font-semibold text-slate-800">Total</span>
          <span className="text-sm font-bold text-forest-700">{formatMoney(report.total)}</span>
        </div>
      </li>
    </ul>
  );
}

export function DashboardPage() {
  const { formatMoney } = useCurrency();
  const permissions = usePermissions();
  const can = (...needed: Permission[]) => needed.some((permission) => permissions.includes(permission));

  const {
    data: summary,
    isError,
    isFetching,
    refetch,
  } = useGetDashboardSummaryQuery(undefined, { pollingInterval: 60_000 });
  // The report endpoints are guarded separately from the dashboard itself, so
  // they are only requested by an account that may read reports.
  const canViewReports = can('REPORTS_VIEW');
  const {
    data: sales,
    isError: salesError,
    refetch: refetchSales,
  } = useGetSalesReportQuery(undefined, { skip: !canViewReports });
  const {
    data: topItems,
    isError: topItemsError,
    refetch: refetchTopItems,
  } = useGetTopSellingItemsQuery({ limit: 5 }, { skip: !canViewReports });
  const {
    data: payments,
    isError: paymentsError,
    refetch: refetchPayments,
  } = useGetPaymentMethodsReportQuery(undefined, { skip: !canViewReports });

  const metrics = [
    can('REPORTS_VIEW') && {
      key: 'revenue',
      label: 'Revenue today',
      value: formatMoney(summary?.today.revenue ?? '0'),
      hint: `${summary?.today.completedOrders ?? 0} order${
        summary?.today.completedOrders === 1 ? '' : 's'
      } completed today`,
      accent: Number(summary?.today.revenue ?? 0) > 0 ? ('positive' as const) : ('default' as const),
      icon: <DollarSign className="h-4 w-4" />,
      featured: true,
    },
    can('ORDERS_READ') && {
      key: 'orders',
      label: 'Orders today',
      value: String(summary?.today.orders ?? 0),
      hint: `${summary?.today.openOrders ?? 0} still open`,
      icon: <ReceiptText className="h-4 w-4" />,
    },
    can('REPORTS_VIEW') && {
      key: 'aov',
      label: 'Avg order value',
      value: formatMoney(summary?.today.averageOrderValue ?? '0'),
      hint: 'completed orders today',
      icon: <TrendingUp className="h-4 w-4" />,
    },
    can('REPORTS_VIEW') && {
      key: 'received',
      label: 'Net received today',
      value: formatMoney(summary?.paymentsToday.netReceived ?? '0'),
      hint: `${summary?.paymentsToday.count ?? 0} payment${
        summary?.paymentsToday.count === 1 ? '' : 's'
      } recorded`,
      icon: <CreditCard className="h-4 w-4" />,
    },
    can('INVENTORY_READ') && {
      key: 'alerts',
      label: 'Inventory alerts',
      value: String((summary?.inventory.lowStock ?? 0) + (summary?.inventory.outOfStock ?? 0)),
      hint:
        (summary?.inventory.outOfStock ?? 0) > 0
          ? `${summary?.inventory.outOfStock} out of stock`
          : `${summary?.inventory.lowStock ?? 0} running low`,
      accent:
        (summary?.inventory.lowStock ?? 0) + (summary?.inventory.outOfStock ?? 0) > 0
          ? ('negative' as const)
          : ('positive' as const),
      icon: <Boxes className="h-4 w-4" />,
    },
  ].filter(Boolean) as {
    key: string;
    label: string;
    value: string;
    hint: string;
    accent?: 'default' | 'positive' | 'negative';
    icon: ReactNode;
    featured?: boolean;
  }[];

  const showError = isError && !summary;
  const showSkeleton = !showError && !summary;

  const errorCard = (
    <section className="rounded-2xl border border-slate-200/70 bg-white shadow-card">
      <div className="flex flex-col items-center gap-3 px-4 py-16 text-center">
        <p className="text-sm text-slate-500">Could not load the dashboard.</p>
        <button type="button" className="btn-secondary" onClick={() => refetch()}>
          <RotateCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      </div>
    </section>
  );

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="A live overview of today's operation — revenue, tables, inventory and sales trends."
        actions={
          <button type="button" className="btn-secondary" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            Refresh
          </button>
        }
      />

      {showError ? (
        errorCard
      ) : showSkeleton ? (
        <div className="space-y-4">
          {metrics.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {metrics.map((metric) => (
                <MetricSkeleton key={metric.key} />
              ))}
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-3">
            {canViewReports && <PanelSkeleton className="lg:col-span-2" bodyClass="h-44" />}
            {can('TABLES_READ') && <PanelSkeleton bodyClass="h-36" />}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            {canViewReports && <PanelSkeleton />}
            {canViewReports && <PanelSkeleton />}
            <div className="flex min-w-0 flex-col gap-4">
              {can('RESERVATIONS_READ') && <PanelSkeleton bodyClass="h-14" />}
              {can('INVENTORY_READ') && <PanelSkeleton bodyClass="h-14" />}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {metrics.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {metrics.map((metric) => (
                <Metric
                  key={metric.key}
                  label={metric.label}
                  value={metric.value}
                  hint={metric.hint}
                  accent={metric.accent}
                  icon={metric.icon}
                  featured={metric.featured}
                />
              ))}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {canViewReports && (
              <DashboardCard
                className="lg:col-span-2"
                title="Sales — last 7 days"
                icon={<TrendingUp className="h-4 w-4" />}
                aside={
                  sales ? (
                    <span className="text-sm font-bold tracking-tight text-slate-900">
                      {formatMoney(sales.items.reduce((sum, item) => sum + Number(item.revenue), 0))}
                    </span>
                  ) : undefined
                }
              >
                <div className="px-4 pb-4 pt-1 sm:px-5">
                  {salesError ? (
                    <SectionError message="Could not load sales." onRetry={() => refetchSales()} />
                  ) : !sales ? (
                    <div className="space-y-3">
                      <Skeleton className="h-40 w-full" />
                      <Skeleton className="h-3 w-2/3" />
                    </div>
                  ) : (
                    <SalesBars items={sales.items} />
                  )}
                </div>
              </DashboardCard>
            )}

            {can('TABLES_READ') && summary && (
              <DashboardCard title="Tables" icon={<LayoutGrid className="h-4 w-4" />}>
                <div className="px-4 pb-4 pt-1 sm:px-5">
                  <TablesSummary summary={summary} />
                </div>
              </DashboardCard>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {canViewReports && (
              <DashboardCard title="Top selling — last 30 days" icon={<BarChart3 className="h-4 w-4" />}>
                {topItemsError ? (
                  <SectionError
                    message="Could not load top selling items."
                    onRetry={() => refetchTopItems()}
                  />
                ) : !topItems ? (
                  <div className="space-y-3 px-4 pb-4 pt-1 sm:px-5">
                    <Skeleton className="h-5 w-full" />
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-5 w-2/3" />
                  </div>
                ) : topItems.items.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      icon={<BarChart3 className="h-6 w-6" />}
                      title="No sales data"
                      description="Completed orders are needed before items appear here."
                    />
                  </div>
                ) : (
                  <ol className="divide-y divide-slate-100">
                    {topItems.items.slice(0, 5).map((item, index) => (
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
              </DashboardCard>
            )}

            {canViewReports && (
              <DashboardCard title="Payments — last 30 days" icon={<CreditCard className="h-4 w-4" />}>
                {paymentsError ? (
                  <SectionError
                    message="Could not load payments."
                    onRetry={() => refetchPayments()}
                  />
                ) : !payments ? (
                  <div className="space-y-3 px-4 pb-4 pt-1 sm:px-5">
                    <Skeleton className="h-5 w-full" />
                    <Skeleton className="h-5 w-3/4" />
                  </div>
                ) : (
                  <PaymentRows report={payments} />
                )}
              </DashboardCard>
            )}

            {(can('RESERVATIONS_READ') || can('INVENTORY_READ')) && summary && (
              <div className="flex min-w-0 flex-col gap-4">
                {can('RESERVATIONS_READ') && (
                  <DashboardCard title="Reservations" icon={<CalendarDays className="h-4 w-4" />}>
                    <div className="grid grid-cols-2 gap-3 px-4 pb-4 pt-1 sm:px-5">
                      <div className="rounded-xl bg-slate-50 px-4 py-3.5">
                        <p className="text-xs text-slate-500">Active today</p>
                        <p className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                          {summary.reservations.today}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 px-4 py-3.5">
                        <p className="text-xs text-slate-500">Upcoming</p>
                        <p className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                          {summary.reservations.upcoming}
                        </p>
                      </div>
                    </div>
                  </DashboardCard>
                )}

                {can('INVENTORY_READ') && (
                  <DashboardCard title="Inventory health" icon={<Boxes className="h-4 w-4" />}>
                    <div className="grid grid-cols-2 gap-3 px-4 pb-4 pt-1 sm:px-5">
                      <div className="rounded-xl bg-amber-50 px-4 py-3.5">
                        <p className="text-xs font-medium text-amber-700">Low stock</p>
                        <p className="mt-1 text-xl font-bold tracking-tight text-amber-800">
                          {summary.inventory.lowStock}
                        </p>
                      </div>
                      <div className="rounded-xl bg-red-50 px-4 py-3.5">
                        <p className="text-xs font-medium text-red-700">Out of stock</p>
                        <p className="mt-1 text-xl font-bold tracking-tight text-red-800">
                          {summary.inventory.outOfStock}
                        </p>
                      </div>
                    </div>
                  </DashboardCard>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
