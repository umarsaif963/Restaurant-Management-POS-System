import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import type { ReceiptPaperSize } from '@restaurant/shared';
import { useGetReceiptQuery } from '@/store/api/orderApi';
import { useListOrderPaymentsQuery } from '@/store/api/paymentApi';
import { Spinner } from '@/components/ui/Spinner';
import { PAYMENT_METHOD_LABELS } from '@/constants/payment';
import { ORDER_TYPE_LABELS, PAYMENT_STATUS_LABELS } from '@/constants/order';
import { formatMoney } from '@/utils/format';
import { formatRegionalDateTime, formatRegionalTime } from '@/utils/settingsFormat';

const META_LABELS = {
  orderNumber: 'Order',
  seatedAt: 'Date',
  takenBy: 'Server',
  customer: 'Customer',
  table: 'Table',
} as const;

const PAPER_CLASS: Record<ReceiptPaperSize, string> = {
  '58mm': 'receipt-paper-58mm max-w-[220px] px-4 py-5 text-[11px]',
  '80mm': 'receipt-paper-80mm max-w-[302px] px-5 py-6 text-xs',
  A4: 'receipt-paper-a4 max-w-[794px] px-8 py-8 text-sm sm:px-10 sm:py-10',
};

const PAPER_LOGO_CLASS: Record<ReceiptPaperSize, string> = {
  '58mm': 'mb-2 h-10 w-10',
  '80mm': 'mb-2.5 h-12 w-12',
  A4: 'mb-4 h-20 w-20',
};

export function PrintReceiptPage() {
  const navigate = useNavigate();
  const { orderId } = useParams<{ orderId: string }>();
  const [printed, setPrinted] = useState(false);

  const { data: receipt, isError, error } = useGetReceiptQuery(orderId ?? '', { skip: !orderId });
  const { data: payments, isFetching } = useListOrderPaymentsQuery(orderId ?? '', { skip: !orderId });

  useEffect(() => {
    if (receipt && !printed) {
      setPrinted(true);
      // Auto printing follows the saved restaurant setting. When it is off,
      // the receipt still opens and staff use the Print button manually.
      if (!receipt.autoPrintReceipt) return;
      const timer = window.setTimeout(() => window.print(), 150);
      return () => window.clearTimeout(timer);
    }
  }, [receipt, printed]);

  if (isError || (!receipt && !orderId)) {
    return (
      <div className="theme-light flex min-h-screen items-center justify-center bg-paper p-6">
        <div className="w-full max-w-sm text-center">
          <p className="text-sm font-medium text-red-700">
            {error instanceof Error ? error.message : 'Receipt could not be loaded.'}
          </p>
          <button type="button" className="btn-secondary mt-4" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-1 h-4 w-4" />
            Go back
          </button>
        </div>
      </div>
    );
  }

  if (!receipt) {
    return (
      <div className="theme-light flex min-h-screen items-center justify-center">
        <Spinner className="h-6 w-6 text-forest-400" />
      </div>
    );
  }

  const order = receipt.order;
  const money = (value: string | number) => formatMoney(value, receipt.currency);
  const showTax = receipt.showTaxOnReceipt && Number(order.taxAmount) !== 0;
  const showServiceCharge = receipt.showServiceChargeOnReceipt && Number(order.serviceChargeAmount) !== 0;
  const showLogo = receipt.showLogoOnReceipt && Boolean(receipt.restaurantLogoUrl);
  const paper = receipt.receiptPaperSize;
  const regional = {
    timezone: receipt.timezone,
    dateFormat: receipt.dateFormat,
    timeFormat: receipt.timeFormat,
  };
  const isA4 = paper === 'A4';

  return (
    <div className="theme-light min-h-screen bg-sand/70 py-6 sm:py-8">
      <style>{`@media print { @page { size: ${isA4 ? 'A4' : `${paper} auto`}; margin: ${isA4 ? '12mm' : '2mm'}; } }`}</style>
      <div className={`mx-auto px-4 ${isA4 ? 'max-w-[860px]' : 'max-w-xl'}`}>
        <div className="no-print mb-4 flex items-center justify-between">
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-1 h-4 w-4" />
            Back
          </button>
          <button type="button" className="btn-primary" onClick={() => window.print()}>
            <Printer className="mr-1 h-4 w-4" />
            Print
          </button>
        </div>

        <div
          className={`print-area mx-auto rounded-xl border border-forest-900/10 bg-white font-mono leading-relaxed text-forest-950 shadow-card ${PAPER_CLASS[paper]}`}
        >
          <header className="border-b-2 border-dashed border-forest-900/25 pb-4 text-center">
            {showLogo && (
              <img
                src={receipt.restaurantLogoUrl ?? undefined}
                alt=""
                className={`mx-auto rounded-lg object-contain ${PAPER_LOGO_CLASS[paper]}`}
              />
            )}
            <h1 className="text-[1.35em] font-bold uppercase tracking-wide">{receipt.restaurantName}</h1>
            {receipt.restaurantAddress && <p className="opacity-70">{receipt.restaurantAddress}</p>}
            {receipt.restaurantPhone && <p className="opacity-70">{receipt.restaurantPhone}</p>}
            {receipt.restaurantEmail && <p className="opacity-70">{receipt.restaurantEmail}</p>}
            {receipt.receiptHeader && (
              <p className="mt-2 whitespace-pre-line opacity-60">{receipt.receiptHeader}</p>
            )}
          </header>

          <section className="border-b border-dashed border-forest-900/25 py-3 opacity-80">
            {receipt.showOrderNumberOnReceipt && (
              <div className="flex justify-between gap-3">
                <span>{META_LABELS.orderNumber}</span>
                <span className="font-semibold">{order.orderNumber}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between gap-3">
              <span>{META_LABELS.seatedAt}</span>
              <span>
                {formatRegionalDateTime(new Date(order.completedAt ?? order.createdAt), regional)}
              </span>
            </div>
            <div className="mt-1 flex justify-between gap-3">
              <span>{META_LABELS.takenBy}</span>
              <span>{order.userName}</span>
            </div>
            {order.orderType === 'DINE_IN' && order.tableNumber !== null && (
              <div className="mt-1 flex justify-between gap-3">
                <span>{META_LABELS.table}</span>
                <span>{String(order.tableNumber).padStart(2, '0')}</span>
              </div>
            )}
            {receipt.showCustomerOnReceipt && order.customerName && (
              <div className="mt-1 flex justify-between gap-3">
                <span>{META_LABELS.customer}</span>
                <span>{order.customerName}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between gap-3">
              <span>Type</span>
              <span>{ORDER_TYPE_LABELS[order.orderType]}</span>
            </div>
          </section>

          {order.items.length > 0 && (
            <section className="border-b border-dashed border-forest-900/25 py-3">
              <div className="flex justify-between text-[0.85em] font-bold uppercase tracking-wider opacity-50">
                <span>Item</span>
                <span>Amount</span>
              </div>
              <ul className="mt-2 space-y-2">
                {order.items.map((item) => (
                  <li key={item.id}>
                    <div className="flex justify-between gap-3 text-[1.08em]">
                      <span>
                        {item.quantity} × {item.name}
                      </span>
                      <span>{money(item.lineTotal)}</span>
                    </div>
                    {item.variationName && <p className="ml-4 opacity-50">{item.variationName}</p>}
                    {item.addOns && item.addOns.length > 0 && (
                      <p className="ml-4 opacity-50">
                        {item.addOns
                          .map((addOn) => `${addOn.name} +${money(addOn.price)}`)
                          .join(', ')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="border-b border-dashed border-forest-900/25 py-3 text-[1.08em]">
            <div className="flex justify-between gap-3">
              <span>Subtotal</span>
              <span>{money(order.subtotal)}</span>
            </div>
            {Number(order.discountAmount) !== 0 && (
              <div className="mt-1 flex justify-between gap-3">
                <span>Discount</span>
                <span>-{money(order.discountAmount)}</span>
              </div>
            )}
            {Number(order.itemDiscountTotal) !== 0 && (
              <div className="mt-1 flex justify-between gap-3">
                <span>Item discounts</span>
                <span>-{money(order.itemDiscountTotal)}</span>
              </div>
            )}
            {showServiceCharge && (
              <div className="mt-1 flex justify-between gap-3">
                <span>Service charge ({Number(receipt.serviceChargePct).toFixed(1)}%)</span>
                <span>{money(order.serviceChargeAmount)}</span>
              </div>
            )}
            {showTax && (
              <div className="mt-1 flex justify-between gap-3">
                <span>
                  Tax {receipt.taxInclusive ? '(included) ' : ''}(
                  {Number(receipt.taxPercentage).toFixed(1)}%)
                </span>
                <span>{money(order.taxAmount)}</span>
              </div>
            )}
            <div className="mt-2 flex justify-between gap-3 border-t border-forest-900/25 pt-2 text-[1.2em] font-bold">
              <span>Total</span>
              <span>{money(order.grandTotal)}</span>
            </div>
            {Number(order.totalPaid) !== 0 && (
              <div className="mt-1 flex justify-between gap-3 opacity-60">
                <span>Paid</span>
                <span>{money(order.totalPaid)}</span>
              </div>
            )}
            {Number(order.balanceDue) !== 0 && (
              <div className="mt-1 flex justify-between gap-3">
                <span>Balance due</span>
                <span>{money(order.balanceDue)}</span>
              </div>
            )}
          </section>

          {/* payment history (module 9) */}
          {!isFetching && payments && payments.length > 0 && (
            <section className="border-b border-dashed border-forest-900/25 py-3 opacity-80">
              <div className="mb-2 flex justify-between text-[0.85em] font-bold uppercase tracking-wider opacity-60">
                <span>Payment method</span>
                <span>Amount</span>
              </div>
              <ul className="space-y-1">
                {payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span>
                      {PAYMENT_METHOD_LABELS[p.method]}
                      {p.isRefund ? ' (refund)' : ''}
                    </span>
                    <span>{money(p.amount)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex justify-between gap-3 border-t border-dashed border-forest-900/25 pt-1 font-semibold">
                <span>Net paid</span>
                <span>{money(order.totalPaid)}</span>
              </div>
              <div className="flex justify-between gap-3 opacity-60">
                <span>Status</span>
                <span>{PAYMENT_STATUS_LABELS[order.paymentStatus]}</span>
              </div>
            </section>
          )}

          <footer className="pt-4 text-center">
            {receipt.receiptFooter && (
              <p className="whitespace-pre-line opacity-60">{receipt.receiptFooter}</p>
            )}
            <p className="mt-1.5 opacity-40">
              {order.orderType === 'DINE_IN' ? 'Thank you for dining with us' : 'Thank you for your order'} ·{' '}
              {formatRegionalTime(new Date(receipt.printedAt), regional)}
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
