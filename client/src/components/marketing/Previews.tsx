import { type ReactNode } from 'react';
import {
  Bell,
  ChefHat,
  CreditCard,
  LayoutDashboard,
  Search,
  ShoppingCart,
  Wifi,
} from 'lucide-react';
import {
  SAMPLE_CATEGORIES,
  SAMPLE_DISHES,
  SAMPLE_PAYMENT_MIX,
  SAMPLE_SALES_BARS,
  SAMPLE_TICKETS,
  SAMPLE_TOP_DISHES,
  SAMPLE_STATS,
  SAMPLE_TICKET_TOTAL,
  SAMPLE_VENUE,
} from './sampleData';

/**
 * Illustrative product previews. These are hand-built mock-ups of the real
 * workspace screens (POS, kitchen display, reports) reusing the same density
 * and terminology as the application - not screenshots, so they can never
 * drift out of date or leak real data.
 */

// ---------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------

interface PreviewFrameProps {
  title?: string;
  address?: string;
  children: ReactNode;
  /** Compact chrome for smaller embedded previews. */
  compact?: boolean;
  /** Dark forest chrome for the kitchen-display frame. */
  tone?: 'light' | 'dark';
  className?: string;
}

/** Browser-style chrome that stages a preview like a real product window. */
export function PreviewFrame({
  title = 'OrderRail',
  address = 'app.orderrail.example',
  children,
  compact = false,
  tone = 'light',
  className = '',
}: PreviewFrameProps) {
  const dark = tone === 'dark';

  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white shadow-stage ${
        dark ? 'border-forest-800' : 'border-forest-900/10'
      } ${className}`}
    >
      <div
        className={`flex items-center gap-3 border-b px-4 py-2.5 ${
          dark
            ? 'border-forest-600/60 bg-forest-700'
            : 'border-forest-900/[0.06] bg-[#f6f1e7]'
        }`}
      >
        <div className="flex gap-1.5" aria-hidden="true">
          <span
            className={`h-2.5 w-2.5 rounded-full ${dark ? 'bg-white/25' : 'bg-forest-900/15'}`}
          />
          <span
            className={`h-2.5 w-2.5 rounded-full ${dark ? 'bg-white/25' : 'bg-forest-900/15'}`}
          />
          <span
            className={`h-2.5 w-2.5 rounded-full ${dark ? 'bg-white/25' : 'bg-forest-900/15'}`}
          />
        </div>
        <div
          className={`hidden min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1 text-[11px] sm:flex ${
            dark ? 'bg-white/10 text-forest-100/70' : 'bg-white/70 text-forest-900/45'
          }`}
        >
          <Wifi className="h-3 w-3 text-clay-400" />
          <span className="truncate">{address}</span>
        </div>
        <p
          className={`ml-auto truncate text-[11px] font-medium ${
            dark ? 'text-forest-100/65' : 'text-forest-900/45'
          }`}
        >
          {title}
        </p>
      </div>
      <div className={compact ? 'bg-white' : 'bg-white'}>{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// POS preview
// ---------------------------------------------------------------------------

function DishCard({
  dish,
  highlighted = false,
}: {
  dish: (typeof SAMPLE_DISHES)[number];
  highlighted?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-2.5 text-left transition ${
        highlighted ? 'border-clay-400 bg-clay-50' : 'border-forest-900/10 bg-white'
      }`}
    >
      <span
        aria-hidden="true"
        className="flex h-10 w-full items-center justify-center rounded-lg bg-sand text-sm font-bold text-[#8f6f4f]"
      >
        {dish.name.charAt(0)}
      </span>
      <span className="mt-2 block truncate text-xs font-semibold text-forest-700">
        {dish.name}
      </span>
      <span className="mt-0.5 flex items-center justify-between text-[10px] text-forest-900/45">
        <span>{dish.note}</span>
        <span className="font-semibold text-forest-900">${dish.price.toFixed(2)}</span>
      </span>
    </div>
  );
}

/** Counter screen: category rail, dish grid, open ticket with totals. */
export function PosPreview({
  className = '',
  variant = 'full',
}: {
  className?: string;
  variant?: 'full' | 'compact';
}) {
  const compact = variant === 'compact';
  // The compact card shows the reference's 2x2 selection of dishes.
  const activeDishes = compact
    ? [SAMPLE_DISHES[0], SAMPLE_DISHES[1], SAMPLE_DISHES[4], SAMPLE_DISHES[5]]
    : SAMPLE_DISHES.slice(0, 8);

  return (
    <PreviewFrame title="Point of sale" className={className}>
      <div className="flex flex-col lg:flex-row">
        {/* Dish grid */}
        <div className={`min-w-0 flex-1 ${compact ? 'p-3 sm:p-4' : 'p-3 sm:p-4'}`}>
          {!compact && (
            <div className="flex items-center gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-forest-900/10 bg-white px-2.5 py-1.5 text-xs text-forest-900/40">
                <Search className="h-3.5 w-3.5" />
                <span className="truncate">Search the menu&hellip;</span>
              </div>
              <div className="flex gap-1.5">
                {SAMPLE_CATEGORIES.map((category, index) => (
                  <span
                    key={category}
                    className={`hidden rounded-lg px-2.5 py-1.5 text-[11px] font-medium sm:inline-flex ${
                      index === 1
                        ? 'bg-forest-700 text-white shadow-sm'
                        : 'text-forest-900/50'
                    }`}
                  >
                    {category}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div
            className={`grid grid-cols-2 gap-2.5 ${
              compact ? 'sm:grid-cols-2' : 'sm:grid-cols-3 xl:grid-cols-4'
            } ${compact ? '' : 'mt-3'}`}
          >
            {activeDishes.map((dish, index) => (
              <DishCard
                key={dish.name}
                dish={dish}
                highlighted={compact ? index === 1 || index === 3 : index === 1 || index === 5}
              />
            ))}
          </div>
        </div>

        {/* Ticket */}
        <div
          className={`border-t border-forest-900/[0.07] bg-white p-3 sm:p-4 lg:border-l lg:border-t-0 ${
            compact ? 'lg:w-56' : 'lg:w-64'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-forest-900/45">
              Open ticket
            </p>
            {!compact && (
              <span className="rounded-md bg-forest-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-forest-700">
                Dine-in
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm font-bold text-forest-700">Table 3 &middot; #1043</p>

          <ul className="mt-3 space-y-2">
            {SAMPLE_TICKETS[1].lines.map((line) => (
              <li key={line.name} className="flex items-start justify-between gap-2 text-xs">
                <span className="min-w-0 text-forest-900/70">
                  <span className="mr-1.5 font-bold text-clay-600">{line.qty}&times;</span>
                  <span className="break-words">{line.name}</span>
                </span>
                <span className="shrink-0 font-medium text-forest-900">
                  ${(line.qty * line.price).toFixed(2)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 space-y-1 border-t border-dashed border-forest-900/10 pt-3 text-xs">
            {!compact && (
              <>
                <div className="flex justify-between text-forest-900/50">
                  <span>Subtotal</span>
                  <span>${SAMPLE_TICKET_TOTAL.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-forest-900/50">
                  <span>Service 10%</span>
                  <span>${(SAMPLE_TICKET_TOTAL * 0.1).toFixed(2)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between pt-1 text-sm font-bold text-forest-700">
              <span>Total</span>
              <span>${(SAMPLE_TICKET_TOTAL * 1.1).toFixed(2)}</span>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="mt-3 flex items-center justify-center gap-1.5 rounded-lg bg-clay-500 py-2 text-xs font-semibold text-white shadow-sm"
          >
            <CreditCard className="h-3.5 w-3.5" />
            Take payment
          </div>
        </div>
      </div>
    </PreviewFrame>
  );
}

// ---------------------------------------------------------------------------
// Kitchen display preview
// ---------------------------------------------------------------------------

const STATUS_STYLES: Record<string, string> = {
  Cooking: 'bg-[#e8dcc2] text-[#7a5a2e]',
  Ready: 'bg-forest-200 text-forest-800',
  Served: 'bg-white/10 text-white/60',
};

/** KDS ticket board with elapsed timers. */
export function KdsPreview({ className = '' }: { className?: string }) {
  return (
    <PreviewFrame title="Kitchen display" tone="dark" className={className}>
      <div className="bg-forest-800 p-3 sm:p-4">
        <div className="flex items-center justify-between px-1 pb-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-forest-200/65">
            Kitchen &middot; Evening service
          </p>
          <p className="flex items-center gap-1.5 text-[11px] text-clay-300">
            <span className="h-1.5 w-1.5 rounded-full bg-clay-300" />
            Live
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {SAMPLE_TICKETS.map((ticket) => (
            <div
              key={ticket.id}
              className="rounded-xl border border-white/10 bg-forest-700/70 p-3 shadow-lg"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-white">{ticket.id}</p>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${STATUS_STYLES[ticket.status]}`}
                >
                  {ticket.status}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-forest-200/60">
                {ticket.table} &middot; {ticket.server}
              </p>

              <ul className="mt-2.5 space-y-1.5">
                {ticket.lines.map((line) => (
                  <li
                    key={line.name}
                    className="flex items-baseline justify-between gap-2 text-xs text-forest-100/85"
                  >
                    <span className="min-w-0">
                      <span className="mr-1.5 font-bold text-white">{line.qty}&times;</span>
                      {line.name}
                    </span>
                  </li>
                ))}
              </ul>

              <p
                className={`mt-3 flex items-center gap-1.5 border-t border-white/10 pt-2 text-[11px] font-semibold ${
                  ticket.minutes >= 10
                    ? 'text-clay-300'
                    : ticket.minutes >= 5
                      ? 'text-amber-300'
                      : 'text-forest-200/55'
                }`}
              >
                <ChefHat className="h-3 w-3" />
                {ticket.minutes} min elapsed
              </p>
            </div>
          ))}
        </div>
      </div>
    </PreviewFrame>
  );
}

// ---------------------------------------------------------------------------
// Reports preview
// ---------------------------------------------------------------------------

const MIX_COLORS = ['bg-clay-500', 'bg-clay-300', 'bg-forest-200'];

/** Dashboard/reporting screen: stat row, hourly chart, top dishes, payment mix. */
export function ReportsPreview({ className = '' }: { className?: string }) {
  return (
    <PreviewFrame title="Reports" className={className}>
      <div className="p-3 sm:p-4">
        <div className="flex items-center justify-between px-1">
          <p className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-forest-700">
            <LayoutDashboard className="h-3.5 w-3.5 text-forest-600" />
            Today at {SAMPLE_VENUE}
          </p>
          <span className="rounded-lg bg-white px-2 py-1 text-[10px] font-medium text-forest-900/45 ring-1 ring-forest-900/10">
            All channels
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {SAMPLE_STATS.map((stat) => (
            <div key={stat.label} className="rounded-xl bg-[#f7f2e8] p-2.5">
              <p className="truncate text-[9px] font-semibold uppercase tracking-[0.08em] text-forest-900/50">
                {stat.label}
              </p>
              <p className="mt-1 text-sm font-bold tracking-tight text-forest-700">
                {stat.value}
              </p>
              <p className="text-[10px] font-semibold text-clay-600">{stat.delta}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 grid gap-2.5 lg:grid-cols-3">
          {/* Hourly bars */}
          <div className="rounded-xl border border-forest-900/10 bg-white p-3 lg:col-span-2">
            <p className="text-[11px] font-semibold text-forest-700">Sales by hour</p>
            <div className="mt-4 flex h-32 items-stretch gap-1.5">
              {SAMPLE_SALES_BARS.map((bar) => (
                <div key={bar.hour} className="flex flex-1 flex-col items-center gap-1 pt-1">
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-sm ${
                        bar.value >= 88 ? 'bg-clay-500' : 'bg-forest-200'
                      }`}
                      style={{ height: `${bar.value}%` }}
                    />
                  </div>
                  <span className="text-[8px] text-forest-900/35">{bar.hour}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Top dishes + payments */}
          <div className="space-y-2.5">
            <div className="rounded-xl border border-forest-900/10 bg-white p-3">
              <p className="text-[11px] font-semibold text-forest-700">Best sellers</p>
              <ul className="mt-2 space-y-1.5">
                {SAMPLE_TOP_DISHES.map((dish) => (
                  <li key={dish.name} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="min-w-0 truncate text-forest-900/65">{dish.name}</span>
                    <span className="shrink-0 font-bold text-forest-700">{dish.orders}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-forest-900/10 bg-white p-3">
              <p className="text-[11px] font-semibold text-forest-700">Payment mix</p>
              <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-forest-50">
                {SAMPLE_PAYMENT_MIX.map((method, index) => (
                  <span
                    key={method.label}
                    className={MIX_COLORS[index]}
                    style={{ width: `${method.share}%` }}
                  />
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-forest-900/50">
                {SAMPLE_PAYMENT_MIX.map((method) => `${method.label} ${method.share}%`).join(
                  ' \u00b7 ',
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </PreviewFrame>
  );
}

// ---------------------------------------------------------------------------
// Small floating widgets
// ---------------------------------------------------------------------------

/** One compact floating card for layered hero compositions. */
export function StatChip({
  icon,
  label,
  value,
  className = '',
}: {
  icon: ReactNode;
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border border-white/80 bg-white/95 px-4 py-3 shadow-pop backdrop-blur ${className}`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-clay-600">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-forest-900/45">
          {label}
        </p>
        <p className="truncate text-sm font-bold tracking-tight text-forest-700">{value}</p>
      </div>
    </div>
  );
}

/** "New order routed to kitchen" toast used in the hero composition. */
export function OrderToast({ className = '' }: { className?: string }) {
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border border-white/80 bg-white/95 px-4 py-3 shadow-pop backdrop-blur ${className}`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-clay-500 text-white shadow-sm shadow-clay-600/25">
        <Bell className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-bold text-forest-800">Order #1044 sent to kitchen</p>
        <p className="truncate text-[11px] text-forest-900/50">
          Pickup &middot; 2 items &middot; just now
        </p>
      </div>
    </div>
  );
}

/** Cart/orders counter chip for hero layering. */
export function CartChip({ className = '' }: { className?: string }) {
  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border border-white/80 bg-white/95 px-4 py-3 shadow-pop backdrop-blur ${className}`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-white">
        <ShoppingCart className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-forest-900/45">
          Open orders
        </p>
        <p className="truncate text-sm font-bold tracking-tight text-forest-700">3 running</p>
      </div>
    </div>
  );
}
