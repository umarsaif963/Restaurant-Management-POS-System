import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  History,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { MenuItemProfile, OrderStatus } from '@restaurant/shared';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { ItemPickModal, type PickedLine } from '@/components/orders/ItemPickModal';
import {
  useAddOrderItemsMutation,
  useGetOrderQuery,
  useGetOrderInventoryMovementsQuery,
  useRemoveOrderItemMutation,
  useUpdateOrderStatusMutation,
} from '@/store/api/orderApi';
import { useListOrderPaymentsQuery, useRecordPaymentMutation, useRefundPaymentMutation } from '@/store/api/paymentApi';
import { useListCategoriesQuery, useListItemsQuery } from '@/store/api/menuApi';
import { useAppSelector } from '@/store/hooks';
import { useToast } from '@/hooks/useToast';
import { useDebounce } from '@/hooks/useDebounce';
import { useCurrency } from '@/hooks/useCurrency';
import { extractApiError } from '@/services/api';
import { INVENTORY_TRANSACTION_TYPE_BADGE, INVENTORY_TRANSACTION_TYPE_LABELS } from '@/constants/inventory';
import { PAYMENT_METHOD_ORDER, PAYMENT_METHOD_LABELS, PAYMENT_METHOD_BADGE } from '@/constants/payment';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUSES_ALLOW_ITEM_EDITS,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/constants/order';

type OrderTypeKey = keyof typeof ORDER_TYPE_LABELS;
type PaymentStatusKey = keyof typeof PAYMENT_STATUS_LABELS;

/**
 * Front-of-house gets a single "advance" action instead of the full transition
 * graph: staff confirm the order, then the same button completes it and reuses
 * the full completion path (completedAt, table release, stock, realtime).
 * The kitchen milestones stay reachable for orders that already carry them.
 */
const ADVANCE: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  PENDING: { to: 'CONFIRMED', label: 'Confirm order' },
  CONFIRMED: { to: 'COMPLETED', label: 'Complete order' },
  PREPARING: { to: 'READY', label: 'Order ready' },
  READY: { to: 'SERVED', label: 'Order served' },
  SERVED: { to: 'COMPLETED', label: 'Order completed' },
};

/** Mirrors the statuses the API allows CANCELLED from. */
const CANCELLABLE: OrderStatus[] = ['PENDING', 'CONFIRMED'];

const FRONT_OF_HOUSE = ['ADMIN', 'MANAGER', 'CASHIER', 'WAITER'];

const TYPE_TONE: Record<OrderTypeKey, string> = {
  DINE_IN: 'text-sky-700',
  TAKEAWAY: 'text-clay-700',
  DELIVERY: 'text-forest-700',
};

const STATUS_TONE: Record<OrderStatus, string> = {
  PENDING: 'text-slate-500',
  CONFIRMED: 'text-forest-600',
  PREPARING: 'text-amber-600',
  READY: 'text-forest-600',
  SERVED: 'text-sky-700',
  COMPLETED: 'text-forest-700',
  CANCELLED: 'text-red-600',
};

const PAYMENT_TONE: Record<PaymentStatusKey, string> = {
  UNPAID: 'text-red-600',
  PARTIAL: 'text-amber-600',
  PAID: 'text-forest-600',
  REFUNDED: 'text-slate-500',
};

const darkField =
  'w-full rounded-xl border border-forest-100/10 bg-forest-800/60 px-3.5 py-2.5 text-sm font-semibold text-white outline-none transition placeholder:font-normal placeholder:text-forest-100/35 focus:border-clay-300/70 focus:ring-2 focus:ring-clay-300/20';

interface OrderDetailModalProps {
  orderId: string | null;
  onClose: () => void;
}

function formatOrderDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Suggested cash amounts above the balance due. For 3,080 this gives 3,500,
 * 4,000 and 5,000 — useful notes without hard-coded values.
 */
function buildCashSuggestions(balanceDue: string): string[] {
  const balance = Number(balanceDue);
  if (!Number.isFinite(balance) || balance <= 0) return [];
  const step = balance < 100 ? 10 : balance < 1000 ? 50 : balance < 10000 ? 500 : 1000;
  const values: number[] = [];
  for (const multiplier of [1, 2, 4, 10]) {
    const value = Math.ceil(balance / (step * multiplier)) * step * multiplier;
    if (value > balance && !values.includes(value)) {
      values.push(value);
    }
  }
  return values.slice(0, 3).map((value) => String(value));
}

const plainNumberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function formatPlainAmount(value: string): string {
  const amount = Number(value);
  return Number.isFinite(amount) ? plainNumberFormatter.format(amount) : value;
}

function TypeGlyph({ type }: { type: OrderTypeKey }) {
  if (type === 'DINE_IN') return <UtensilsCrossed className="h-4 w-4" />;
  if (type === 'DELIVERY') return <Truck className="h-4 w-4" />;
  return <ShoppingBag className="h-4 w-4" />;
}

function StatusGlyph({ status }: { status: OrderStatus }) {
  if (status === 'CANCELLED') return <AlertCircle className="h-4 w-4" />;
  if (status === 'PENDING' || status === 'PREPARING') return <Clock className="h-4 w-4" />;
  return <CheckCircle2 className="h-4 w-4" />;
}

function PaymentGlyph({ status }: { status: PaymentStatusKey }) {
  if (status === 'UNPAID') return <AlertCircle className="h-4 w-4" />;
  if (status === 'PARTIAL') return <Clock className="h-4 w-4" />;
  if (status === 'REFUNDED') return <RotateCcw className="h-4 w-4" />;
  return <CheckCircle2 className="h-4 w-4" />;
}

function LoadingBody() {
  return (
    <div
      className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]"
      aria-busy="true"
      aria-label="Loading order"
    >
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
        <div className="flex gap-3">
          <Skeleton className="h-11 w-36 rounded-xl" />
          <Skeleton className="h-11 w-32 rounded-xl" />
        </div>
      </div>
      <Skeleton className="h-[460px] rounded-2xl" />
    </div>
  );
}

export function OrderDetailModal({ orderId, onClose }: OrderDetailModalProps) {
  const toast = useToast();
  const { currency, formatMoney } = useCurrency();
  const currentUser = useAppSelector((state) => state.auth.user);
  const canOperate = currentUser ? FRONT_OF_HOUSE.includes(currentUser.role) : false;

  const { data: order, isFetching, isError, error, refetch } = useGetOrderQuery(orderId ?? '', {
    skip: !orderId,
  });
  const { data: categories } = useListCategoriesQuery(undefined, { skip: !orderId });

  const [menuOpen, setMenuOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState<MenuItemProfile | null>(null);
  const [cancelArmed, setCancelArmed] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  // payments (module 9)
  const [showPaymentHistory, setShowPaymentHistory] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'CARD' | 'BANK_TRANSFER' | 'OTHER'>('CASH');
  const [tendered, setTendered] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [showRefundInput, setShowRefundInput] = useState<string | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundNotes, setRefundNotes] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const prefilledOrderId = useRef<string | null>(null);

  const { data: payments, isFetching: paymentsFetching } = useListOrderPaymentsQuery(orderId ?? '', {
    skip: !orderId,
  });
  const { data: movements } = useGetOrderInventoryMovementsQuery(orderId ?? '', { skip: !orderId });

  const [recordPayment] = useRecordPaymentMutation();
  const [refundPayment] = useRefundPaymentMutation();

  const debouncedSearch = useDebounce(search, 250);
  const { data: items } = useListItemsQuery(
    {
      limit: 60,
      categoryId: categoryId || undefined,
      search: debouncedSearch || undefined,
      status: 'ACTIVE' as const,
    },
    { skip: !orderId },
  );

  const [addItems, { isLoading: adding }] = useAddOrderItemsMutation();
  const [removeItem, { isLoading: removing }] = useRemoveOrderItemMutation();
  const [updateStatus, { isLoading: updatingStatus }] = useUpdateOrderStatusMutation();

  // Reset all local form state when another order is opened.
  useEffect(() => {
    setMenuOpen(false);
    setCategoryId('');
    setSearch('');
    setPicking(null);
    setCancelArmed(false);
    setCancelReason('');
    setShowPaymentHistory(false);
    setAmount('');
    setMethod('CASH');
    setTendered('');
    setNotes('');
    setShowRefundInput(null);
    setRefundAmount('');
    setRefundNotes('');
    prefilledOrderId.current = null;
  }, [orderId]);

  // The reference starts the amount and cash fields at the balance due.
  useEffect(() => {
    if (!order || prefilledOrderId.current === order.id) return;
    prefilledOrderId.current = order.id;
    if (Number(order.balanceDue) > 0) {
      setAmount(order.balanceDue);
      setTendered(order.balanceDue);
    }
  }, [order, orderId]);

  useEffect(() => {
    if (!orderId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [orderId, onClose]);

  const canEditItems =
    canOperate && order ? (ORDER_STATUSES_ALLOW_ITEM_EDITS as readonly string[]).includes(order.status) : false;

  const advance = order ? ADVANCE[order.status] : undefined;
  const canCancelOrder = order ? CANCELLABLE.includes(order.status) : false;
  const canRecordPayment = Boolean(
    canOperate && order && order.status !== 'CANCELLED' && Number(order.balanceDue) > 0,
  );

  const tenderedNumber = Number(tendered);
  const targetNumber = Number(amount || order?.balanceDue || 0);
  const changeToReturn =
    Number.isFinite(tenderedNumber) && Number.isFinite(targetNumber)
      ? Math.max(0, tenderedNumber - targetNumber)
      : 0;
  const paymentAmount = method === 'CASH' && tendered ? tendered : amount;
  const canSubmitPayment = Boolean(paymentAmount) && Number(paymentAmount) > 0;
  const cashSuggestions = order ? buildCashSuggestions(order.balanceDue) : [];
  const showBalanceInTotals = Boolean(order && !canRecordPayment && Number(order.balanceDue) !== 0);

  async function handleAddLine(picked: PickedLine) {
    if (!order) return;
    try {
      const updated = await addItems({
        id: order.id,
        data: { items: [{ ...picked }] },
      }).unwrap();
      toast.success('Item added', `${updated.orderNumber} now has ${updated.items.length} line items.`);
      setPicking(null);
      setMenuOpen(false);
      setSearch('');
      setCategoryId('');
    } catch (error) {
      toast.error('Could not add item', extractApiError(error).message);
    }
  }

  async function handleRemove(itemId: string) {
    if (!order) return;
    try {
      const updated = await removeItem({ id: order.id, itemId }).unwrap();
      toast.success('Item removed', `${updated.orderNumber} was re-totaled.`);
    } catch (error) {
      toast.error('Could not remove item', extractApiError(error).message);
    }
  }

  async function handleStatus(next: OrderStatus) {
    if (!order) return;
    if (next === 'CANCELLED' && !cancelReason.trim()) {
      setCancelArmed(true);
      return;
    }
    try {
      await updateStatus({
        id: order.id,
        data: next === 'CANCELLED' ? { status: next, cancelledReason: cancelReason.trim() } : { status: next },
      }).unwrap();
      toast.success(
        'Order updated',
        `Order ${order.orderNumber} is now ${ORDER_STATUS_LABELS[next].toLowerCase()}.`,
      );
      setCancelArmed(false);
      setCancelReason('');
    } catch (error) {
      toast.error('Could not update status', extractApiError(error).message);
    }
  }

  async function handleRecordPayment() {
    if (!order) return;
    setSubmittingPayment(true);
    try {
      // For cash, the entered "tendered" can exceed the balance — the server
      // applies only the balance and records the change. For card/bank, the
      // amount is applied exactly as entered (partial payments supported).
      const appliedAmount = method === 'CASH' && tendered ? tendered : amount;
      const body = { amount: appliedAmount, method, notes: notes || undefined };
      await recordPayment({ id: order.id, ...body }).unwrap();
      toast.success(
        'Payment recorded',
        `${PAYMENT_METHOD_LABELS[method]} of ${formatMoney(body.amount)} accepted.`,
      );
      setAmount('');
      setTendered('');
      setNotes('');
      setShowPaymentHistory(true);
    } catch (error) {
      toast.error('Could not record payment', extractApiError(error).message);
    } finally {
      setSubmittingPayment(false);
    }
  }

  async function handleRefund(paymentId: string, paymentAmount: string) {
    if (!order) return;
    setSubmittingRefund(true);
    try {
      const body = { amount: refundAmount || paymentAmount, notes: refundNotes || undefined };
      await refundPayment({ id: order.id, paymentId, body }).unwrap();
      toast.success('Refund recorded', `${formatMoney(refundAmount || paymentAmount)} refunded.`);
      setShowRefundInput(null);
      setRefundAmount('');
      setRefundNotes('');
    } catch (error) {
      toast.error('Could not process refund', extractApiError(error).message);
    } finally {
      setSubmittingRefund(false);
    }
  }

  const isManagerOrAdmin = currentUser ? ['ADMIN', 'MANAGER'].includes(currentUser.role) : false;

  if (!orderId) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-paper"
      role="dialog"
      aria-modal="true"
      aria-label="Order detail"
    >
      <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        {/* ---- Page header ---- */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <button
              type="button"
              onClick={onClose}
              className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-forest-900/10 bg-white text-forest-950 shadow-sm transition hover:bg-forest-50 focus:outline-none focus:ring-2 focus:ring-clay-500/40"
              aria-label="Close order detail"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-2xl font-bold tracking-tight text-forest-950 sm:text-[28px]">
                  {order ? `Order ${order.orderNumber}` : 'Order detail'}
                </h1>
                {order && isFetching && <Spinner className="h-4 w-4 shrink-0 text-slate-400" />}
              </div>
              {order && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] font-semibold">
                  <span className={`inline-flex items-center gap-1.5 ${TYPE_TONE[order.orderType]}`}>
                    <TypeGlyph type={order.orderType} />
                    {ORDER_TYPE_LABELS[order.orderType]}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 ${STATUS_TONE[order.status]}`}>
                    <StatusGlyph status={order.status} />
                    {ORDER_STATUS_LABELS[order.status]}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 ${PAYMENT_TONE[order.paymentStatus]}`}>
                    <PaymentGlyph status={order.paymentStatus} />
                    {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                  </span>
                </div>
              )}
            </div>
          </div>
          {order && (
            <a
              href={`/print/receipt/${order.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 shrink-0 items-center justify-center self-start rounded-xl border border-forest-900/10 bg-white px-4 text-sm font-semibold text-forest-900 shadow-sm transition hover:bg-forest-50"
              title="Open a printable customer receipt"
            >
              Print receipt
            </a>
          )}
        </header>

        {order?.cancelledReason && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
            <span className="font-semibold">Cancelled:</span> {order.cancelledReason}
          </div>
        )}

        <div className="mt-5">
          {!order && isError ? (
            <div className="rounded-2xl border border-forest-900/[0.08] bg-white p-4 shadow-card">
              <EmptyState
                icon={<AlertCircle className="h-6 w-6" />}
                title="Could not load this order"
                description={extractApiError(error).message}
                action={
                  <button type="button" className="btn-secondary" onClick={() => refetch()}>
                    Try again
                  </button>
                }
              />
            </div>
          ) : !order ? (
            <LoadingBody />
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]">
              {/* ---- Left column ---- */}
              <div className="min-w-0 space-y-4">
                {/* Info card */}
                <section className="rounded-2xl border border-forest-900/[0.08] bg-white p-5 shadow-card sm:p-6">
                  <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Customer</dt>
                      <dd className="mt-1 break-words text-sm font-semibold text-forest-950">
                        {order.customerName ?? 'Walk-in'}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Seat</dt>
                      <dd
                        className="mt-1 text-sm font-semibold text-forest-950"
                        title={order.tableName ?? undefined}
                      >
                        {order.orderType === 'DINE_IN' && order.tableNumber !== null
                          ? `Table ${String(order.tableNumber).padStart(2, '0')}`
                          : '—'}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Taken by</dt>
                      <dd className="mt-1 break-words text-sm font-semibold leading-snug text-forest-950">
                        {order.userName}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">Created</dt>
                      <dd className="mt-1 text-sm font-semibold text-forest-950">
                        {formatOrderDate(order.createdAt)}
                      </dd>
                      {order.completedAt && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Completed {formatOrderDate(order.completedAt)}
                        </p>
                      )}
                    </div>
                  </dl>
                </section>

                {/* Notes (shown only when the order has notes) */}
                {(order.notes || order.kitchenNotes) && (
                  <section className="grid gap-4 sm:grid-cols-2">
                    {order.notes && (
                      <div className="rounded-2xl border border-forest-900/[0.08] bg-white p-4 shadow-card">
                        <p className="text-xs text-slate-500">Order notes</p>
                        <p className="mt-1 text-sm italic text-forest-900/80">“{order.notes}”</p>
                      </div>
                    )}
                    {order.kitchenNotes && (
                      <div className="rounded-2xl border border-amber-200/70 bg-amber-50/70 p-4 shadow-card">
                        <p className="text-xs text-amber-700">Kitchen notes</p>
                        <p className="mt-1 text-sm italic text-amber-900">“{order.kitchenNotes}”</p>
                      </div>
                    )}
                  </section>
                )}

                {/* Items + totals card */}
                <section className="rounded-2xl border border-forest-900/[0.08] bg-white p-5 shadow-card sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-base font-bold tracking-tight text-forest-950">Items</h2>
                    {canEditItems && !menuOpen && (
                      <button
                        type="button"
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-forest-900/10 bg-white px-3.5 py-2 text-sm font-semibold text-forest-900 shadow-sm transition hover:bg-forest-50"
                        onClick={() => setMenuOpen(true)}
                      >
                        <Plus className="h-4 w-4" />
                        Add items
                      </button>
                    )}
                  </div>

                  {menuOpen && (
                    <div className="mt-4 rounded-xl border border-forest-900/[0.08] bg-paper/60 p-3">
                      <div className="mb-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className={
                            categoryId === '' ? 'chip chip-active px-2.5 py-1 text-xs' : 'chip px-2.5 py-1 text-xs'
                          }
                          onClick={() => setCategoryId('')}
                        >
                          All
                        </button>
                        {(categories ?? []).map((category) => (
                          <button
                            key={category.id}
                            type="button"
                            className={
                              categoryId === category.id
                                ? 'chip chip-active px-2.5 py-1 text-xs'
                                : 'chip px-2.5 py-1 text-xs'
                            }
                            onClick={() => setCategoryId(category.id)}
                          >
                            {category.name}
                          </button>
                        ))}
                        <div className="relative ml-auto w-full max-w-[220px]">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="search"
                            className="input py-1.5 pl-8 text-sm"
                            placeholder="Search…"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            aria-label="Search menu items"
                          />
                        </div>
                      </div>
                      <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto pr-1 md:grid-cols-3">
                        {(items?.items ?? []).map((item) => {
                          const hasOptions = item.variations.length > 0 || item.addOns.length > 0;
                          if (!item.available) {
                            return (
                              <div
                                key={item.id}
                                className="rounded-xl border border-forest-900/[0.06] bg-white/60 p-2.5 text-xs text-slate-300"
                              >
                                {item.name}
                              </div>
                            );
                          }
                          return (
                            <button
                              key={item.id}
                              type="button"
                              disabled={adding}
                              className="flex items-center justify-between gap-2 rounded-xl border border-forest-900/10 bg-white p-2.5 text-left text-xs shadow-sm transition hover:border-clay-300 hover:bg-clay-50 disabled:opacity-50"
                              onClick={() =>
                                hasOptions
                                  ? setPicking(item)
                                  : handleAddLine({ menuItemId: item.id, quantity: 1, addOnIds: [] })
                              }
                            >
                              <span className="font-semibold text-forest-900">{item.name}</span>
                              <span className="shrink-0 font-semibold text-clay-700">
                                {formatMoney(item.price)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {(items?.items.length ?? 0) === 0 && (
                        <p className="py-4 text-center text-xs text-slate-400">No items match.</p>
                      )}
                    </div>
                  )}

                  {order.items.length === 0 ? (
                    <p className="mt-4 rounded-xl border border-dashed border-forest-900/15 px-4 py-8 text-center text-sm text-slate-400">
                      No items yet.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-4">
                      {order.items.map((item) => (
                        <li key={item.id} className="flex items-center gap-3 sm:gap-4">
                          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-clay-50 text-sm font-bold text-clay-700">
                            {item.quantity}×
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-bold leading-snug text-forest-950">{item.name}</p>
                            {item.variationName && (
                              <p className="mt-0.5 text-xs text-slate-500">{item.variationName}</p>
                            )}
                            {item.addOns && item.addOns.length > 0 && (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {item.addOns
                                  .map((addOn) => `${addOn.name} +${formatMoney(addOn.price)}`)
                                  .join(', ')}
                              </p>
                            )}
                            {item.notes && (
                              <p className="mt-0.5 text-xs italic text-slate-400">“{item.notes}”</p>
                            )}
                          </div>
                          <span className="shrink-0 text-[15px] font-bold tabular-nums text-forest-950">
                            {formatMoney(item.lineTotal)}
                          </span>
                          {canEditItems && (
                            <button
                              type="button"
                              disabled={removing}
                              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-forest-900/10 bg-white text-red-500 shadow-sm transition hover:border-red-200 hover:bg-red-50 disabled:opacity-40"
                              onClick={() => handleRemove(item.id)}
                              aria-label={`Remove ${item.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  <dl className="mt-5 space-y-2 border-t border-forest-900/[0.08] pt-4 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Subtotal</dt>
                      <dd className="font-medium tabular-nums text-slate-500">
                        {formatMoney(order.subtotal)}
                      </dd>
                    </div>
                    {Number(order.itemDiscountTotal) !== 0 && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">Item discounts</dt>
                        <dd className="font-medium tabular-nums text-slate-500">
                          −{formatMoney(order.itemDiscountTotal)}
                        </dd>
                      </div>
                    )}
                    {Number(order.discountAmount) !== 0 && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">Discount</dt>
                        <dd className="font-medium tabular-nums text-slate-500">
                          −{formatMoney(order.discountAmount)}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-500">Tax</dt>
                      <dd className="font-medium tabular-nums text-slate-500">{formatMoney(order.taxAmount)}</dd>
                    </div>
                    {Number(order.serviceChargeAmount) !== 0 && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">Service charge</dt>
                        <dd className="font-medium tabular-nums text-slate-500">
                          {formatMoney(order.serviceChargeAmount)}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between gap-4 pt-1 text-lg font-bold text-forest-950 sm:text-xl">
                      <dt>Total</dt>
                      <dd className="tabular-nums">{formatMoney(order.grandTotal)}</dd>
                    </div>
                    {showBalanceInTotals && (
                      <div className="flex justify-between gap-4 text-sm font-semibold text-red-600">
                        <dt>Balance due</dt>
                        <dd className="tabular-nums">{formatMoney(order.balanceDue)}</dd>
                      </div>
                    )}
                  </dl>
                </section>

                {/* Status actions */}
                {canOperate && !cancelArmed && (
                  <div className="flex flex-wrap items-center gap-3">
                    {advance && (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-clay-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-clay-700 focus:outline-none focus:ring-2 focus:ring-clay-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={() => handleStatus(advance.to)}
                      >
                        {updatingStatus ? 'Updating…' : advance.label}
                      </button>
                    )}
                    {canCancelOrder && (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-red-200 bg-white px-6 py-2.5 text-sm font-semibold text-red-600 shadow-sm transition hover:border-red-300 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={() => handleStatus('CANCELLED')}
                      >
                        Cancel order
                      </button>
                    )}
                    {!advance && !canCancelOrder && (
                      <p className="flex items-center gap-2 text-xs text-slate-400">
                        <ClipboardList className="h-4 w-4" />
                        This order is closed.
                      </p>
                    )}
                  </div>
                )}

                {cancelArmed && (
                  <section className="rounded-2xl border border-red-200 bg-red-50 p-4">
                    <h3 className="text-sm font-semibold text-red-800">
                      Cancel order {order.orderNumber}?
                    </h3>
                    <input
                      type="text"
                      className="input mt-2"
                      placeholder="Required — tell the kitchen why"
                      value={cancelReason}
                      onChange={(event) => setCancelReason(event.target.value)}
                      maxLength={500}
                      autoFocus
                    />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={updatingStatus}
                        className="btn-danger min-h-10"
                        onClick={() => handleStatus('CANCELLED')}
                      >
                        Confirm cancellation
                      </button>
                      <button
                        type="button"
                        className="btn-secondary min-h-10"
                        onClick={() => setCancelArmed(false)}
                      >
                        Keep open
                      </button>
                    </div>
                  </section>
                )}

                {/* Stock movements (only shown when movements exist) */}
                {movements && movements.items.length > 0 && (
                  <section className="rounded-2xl border border-forest-900/[0.08] bg-white p-5 shadow-card sm:p-6">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-forest-950">
                      <History className="h-4 w-4 text-slate-400" />
                      Stock movements
                    </h2>
                    <ul className="mt-3 space-y-2">
                      {movements.items.map((movement) => (
                        <li
                          key={movement.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-forest-900/[0.07] bg-paper/60 px-3 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Badge variant={INVENTORY_TRANSACTION_TYPE_BADGE[movement.type]}>
                              {INVENTORY_TRANSACTION_TYPE_LABELS[movement.type]}
                            </Badge>
                            <span className="truncate text-sm font-medium text-forest-900">
                              {movement.itemName}
                            </span>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold tabular-nums text-forest-900">
                              {movement.quantity}
                            </p>
                            <p className="text-xs text-slate-400">
                              {movement.userName ?? 'System'} · {new Date(movement.createdAt).toLocaleString()}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>

              {/* ---- Right column: dark payment panel ---- */}
              <aside className="rounded-2xl bg-forest-900 p-5 text-white shadow-card sm:p-6 lg:sticky lg:top-6">
                <p className="text-sm font-medium text-clay-100/80">Balance due</p>
                <p className="mt-1.5 text-3xl font-extrabold tracking-tight text-clay-300 sm:text-4xl">
                  {formatMoney(order.balanceDue)}
                </p>
                <div className="my-4 border-t border-dashed border-forest-100/20" />

                {canRecordPayment ? (
                  <div className="space-y-3.5">
                    <h2 className="text-base font-bold text-white">Collect payment</h2>
                    <div>
                      <label htmlFor="payment-method" className="block text-xs font-medium text-forest-100/70">
                        Method
                      </label>
                      <div className="relative mt-1.5">
                        <select
                          id="payment-method"
                          className={`${darkField} cursor-pointer appearance-none pr-10`}
                          value={method}
                          onChange={(e) =>
                            setMethod(e.target.value as 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'OTHER')
                          }
                        >
                          {PAYMENT_METHOD_ORDER.map((m) => (
                            <option key={m} value={m}>
                              {PAYMENT_METHOD_LABELS[m]}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-forest-100/60" />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="payment-amount" className="block text-xs font-medium text-forest-100/70">
                        Amount ({currency})
                      </label>
                      <input
                        id="payment-amount"
                        type="text"
                        inputMode="decimal"
                        className={`${darkField} mt-1.5`}
                        placeholder={order.balanceDue}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </div>

                    {method === 'CASH' && (
                      <div>
                        <label
                          htmlFor="payment-tendered"
                          className="block text-xs font-medium text-forest-100/70"
                        >
                          Cash tendered ({currency})
                        </label>
                        <input
                          id="payment-tendered"
                          type="text"
                          inputMode="decimal"
                          className={`${darkField} mt-1.5`}
                          placeholder={order.balanceDue}
                          value={tendered}
                          onChange={(e) => setTendered(e.target.value)}
                        />
                        <div className="mt-3 grid grid-cols-4 gap-2">
                          <button
                            type="button"
                            disabled={submittingPayment}
                            className="rounded-xl border border-forest-100/10 bg-forest-800/40 px-2 py-2.5 text-xs font-bold text-white transition hover:border-clay-300/50 hover:bg-forest-800 disabled:opacity-40"
                            onClick={() => setTendered(order.balanceDue)}
                          >
                            Exact
                          </button>
                          {cashSuggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              disabled={submittingPayment}
                              className="rounded-xl border border-forest-100/10 bg-forest-800/40 px-2 py-2.5 text-xs font-bold text-white transition hover:border-clay-300/50 hover:bg-forest-800 disabled:opacity-40"
                              onClick={() => setTendered(suggestion)}
                            >
                              {formatPlainAmount(suggestion)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between rounded-xl bg-forest-800/50 px-4 py-3 text-sm">
                      <span className="text-forest-100/70">Change to return</span>
                      <span className="font-bold tabular-nums text-white">{formatMoney(changeToReturn)}</span>
                    </div>

                    <div>
                      <label htmlFor="payment-notes" className="block text-xs font-medium text-forest-100/70">
                        Notes
                      </label>
                      <input
                        id="payment-notes"
                        type="text"
                        className={`${darkField} mt-1.5`}
                        placeholder="Optional"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>

                    <button
                      type="button"
                      disabled={submittingPayment || !canSubmitPayment}
                      className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-clay-400 px-4 py-3 text-sm font-bold text-forest-950 shadow-sm transition hover:bg-clay-300 focus:outline-none focus:ring-2 focus:ring-clay-300 focus:ring-offset-2 focus:ring-offset-forest-900 disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={handleRecordPayment}
                    >
                      {submittingPayment
                        ? 'Recording…'
                        : `Record ${PAYMENT_METHOD_LABELS[method].toLowerCase()} payment`}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-forest-100/70">
                    {order.status === 'CANCELLED'
                      ? 'This order is cancelled. Payment cannot be collected.'
                      : 'No payment is due on this order.'}
                  </p>
                )}

                <button
                  type="button"
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-forest-100/10 bg-transparent px-4 py-2.5 text-sm font-semibold text-white transition hover:border-forest-100/25 hover:bg-forest-800/40"
                  onClick={() => setShowPaymentHistory((v) => !v)}
                  aria-expanded={showPaymentHistory}
                >
                  {showPaymentHistory ? 'Hide' : 'Show'} payment history ({payments?.length ?? 0})
                </button>

                {showPaymentHistory && (
                  <div className="mt-3">
                    {paymentsFetching ? (
                      <div className="flex justify-center py-5">
                        <Spinner className="text-white" />
                      </div>
                    ) : !payments?.length ? (
                      <p className="rounded-xl border border-forest-100/10 bg-forest-800/30 px-4 py-4 text-center text-xs text-forest-100/60">
                        No payments recorded yet.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {payments.map((p) => (
                          <li
                            key={p.id}
                            className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-forest-100/10 bg-forest-800/50 p-3 text-sm"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant={PAYMENT_METHOD_BADGE[p.method]}>
                                  {PAYMENT_METHOD_LABELS[p.method]}
                                </Badge>
                                <span className="font-semibold tabular-nums text-white">
                                  {formatMoney(p.amount)}
                                </span>
                                {p.isRefund && (
                                  <Badge variant="red">Refund of {p.refundOfId?.slice(0, 8)}</Badge>
                                )}
                              </div>
                              <div className="mt-1 text-xs text-forest-100/60">
                                {p.receivedByName ?? '—'} · {new Date(p.paidAt).toLocaleTimeString()}
                              </div>
                              {p.changeDue && (
                                <div className="mt-0.5 text-xs text-clay-200">
                                  Change {formatMoney(p.changeDue)}
                                </div>
                              )}
                            </div>
                            {!p.isRefund && isManagerOrAdmin && (
                              <div className="shrink-0">
                                {showRefundInput === p.id ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      className="w-20 rounded-lg border border-forest-100/10 bg-forest-800 px-2 py-1.5 text-xs text-white outline-none placeholder:text-forest-100/35 focus:border-clay-300/70"
                                      placeholder={p.amount}
                                      value={refundAmount}
                                      onChange={(e) => setRefundAmount(e.target.value)}
                                    />
                                    <button
                                      type="button"
                                      className="rounded-lg bg-red-500 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-600 disabled:opacity-50"
                                      disabled={submittingRefund}
                                      onClick={() => handleRefund(p.id, p.amount)}
                                    >
                                      {submittingRefund ? '…' : 'Refund'}
                                    </button>
                                    <button
                                      type="button"
                                      className="rounded-lg border border-forest-100/10 bg-forest-800 px-2.5 py-1.5 text-xs text-forest-100/70 transition hover:bg-forest-700"
                                      onClick={() => {
                                        setShowRefundInput(null);
                                        setRefundAmount('');
                                        setRefundNotes('');
                                      }}
                                      aria-label="Cancel refund"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="rounded-lg border border-red-400/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/20"
                                    onClick={() => {
                                      setShowRefundInput(p.id);
                                      setRefundAmount('');
                                      setRefundNotes('');
                                    }}
                                  >
                                    Refund
                                  </button>
                                )}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      </div>

      <ItemPickModal item={picking} onClose={() => setPicking(null)} onAdd={handleAddLine} />
    </div>
  );
}
