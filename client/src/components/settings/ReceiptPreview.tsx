import type { ReceiptPaperSize, SettingsView } from '@restaurant/shared';
import { formatMoney } from '@/utils/format';
import { formatRegionalDateTime } from '@/utils/settingsFormat';
import { fromCents, percentOf, taxIncludedIn } from '@/utils/money';

export interface ReceiptPreviewDraft {
  receiptHeader: string;
  receiptFooter: string;
  showLogoOnReceipt: boolean;
  showTaxOnReceipt: boolean;
  showServiceChargeOnReceipt: boolean;
  showCustomerOnReceipt: boolean;
  showOrderNumberOnReceipt: boolean;
  receiptPaperSize: ReceiptPaperSize;
  autoPrintReceipt: boolean;
}

interface ReceiptPreviewProps {
  view: SettingsView;
  draft: ReceiptPreviewDraft;
  logoUrl: string | null;
}

const SAMPLE_ORDER_NUMBER = 'ORD000123';
const SAMPLE_ITEMS = [
  { name: 'Classic Cheeseburger', quantity: 1, lineTotal: '9.500', taxRate: 10 },
  { name: 'Margherita Pizza', quantity: 1, lineTotal: '12.000', taxRate: 10 },
  { name: 'Coca-Cola', quantity: 2, lineTotal: '5.000', taxRate: 0 },
];

const PAPER_CLASS: Record<ReceiptPaperSize, string> = {
  '58mm': 'w-[200px] px-3 py-4 text-[9px]',
  '80mm': 'w-[292px] px-5 py-5 text-[10.5px]',
  A4: 'w-full max-w-[520px] px-8 py-8 text-[12px]',
};

/**
 * Live receipt mock for the Receipts section. Amounts are fixed sample values
 * formatted in the tenant's base currency; labels and visibility follow the
 * current choices on the page so staff see the effect before saving.
 */
export function ReceiptPreview({ view, draft, logoUrl }: ReceiptPreviewProps) {
  const { settings, restaurant } = view;
  const money = (value: string | number) => formatMoney(value, restaurant.currency);

  const subtotalCents = SAMPLE_ITEMS.reduce((sum, item) => sum + Math.round(parseFloat(item.lineTotal) * 1000), 0);
  const rawTaxCents = SAMPLE_ITEMS.reduce((sum, item) => {
    const lineCents = Math.round(parseFloat(item.lineTotal) * 1000);
    if (!settings.taxEnabled) return sum;
    const rate = item.taxRate > 0 ? String(item.taxRate) : settings.taxPercentage;
    return sum + (settings.taxInclusive ? taxIncludedIn(lineCents, rate) : percentOf(lineCents, rate));
  }, 0);
  const serviceApplies =
    settings.serviceChargeEnabled &&
    ((settings.defaultOrderType === 'DINE_IN' && settings.serviceChargeDineIn) ||
      (settings.defaultOrderType === 'TAKEAWAY' && settings.serviceChargeTakeaway) ||
      (settings.defaultOrderType === 'DELIVERY' && settings.serviceChargeDelivery));
  const serviceCents = serviceApplies ? percentOf(subtotalCents, settings.serviceChargePct) : 0;
  const grandTotalCents =
    subtotalCents + (settings.taxEnabled && !settings.taxInclusive ? rawTaxCents : 0) + serviceCents;

  const showTax = draft.showTaxOnReceipt && settings.taxEnabled;
  const showService = draft.showServiceChargeOnReceipt && serviceApplies;
  const now = new Date();
  const dateLabel = formatRegionalDateTime(now, {
    timezone: settings.timezone,
    dateFormat: settings.dateFormat,
    timeFormat: settings.timeFormat,
  });
  const logo = logoUrl && draft.showLogoOnReceipt;
  const headerLines = draft.receiptHeader.split('\n').filter((line) => line.trim() !== '');
  const footerLines = draft.receiptFooter.split('\n').filter((line) => line.trim() !== '');

  return (
    <div className="theme-light flex justify-center overflow-x-auto rounded-2xl border border-forest-900/[0.08] bg-sand/60 p-4 sm:p-6">
      <div
        className={`shrink-0 rounded-xl border border-forest-900/10 bg-white font-mono leading-relaxed text-forest-950 shadow-card ${PAPER_CLASS[draft.receiptPaperSize]}`}
        aria-label="Receipt preview"
      >
        <header className="border-b border-dashed border-forest-900/25 pb-3 text-center">
          {logo && (
            <img
              src={logoUrl ?? undefined}
              alt=""
              className="mx-auto mb-2 h-10 w-10 rounded-lg object-contain"
            />
          )}
          <p className="text-[1.25em] font-bold uppercase tracking-wide">{restaurant.name}</p>
          {restaurant.address && <p className="opacity-70">{restaurant.address}</p>}
          {restaurant.phone && <p className="opacity-70">{restaurant.phone}</p>}
          {restaurant.email && <p className="opacity-70">{restaurant.email}</p>}
          {headerLines.length > 0 && (
            <div className="mt-2 whitespace-pre-line opacity-60">
              {headerLines.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>
          )}
        </header>

        <section className="space-y-1 border-b border-dashed border-forest-900/25 py-3">
          {draft.showOrderNumberOnReceipt && (
            <div className="flex justify-between gap-3">
              <span>Order</span>
              <span className="font-semibold">{SAMPLE_ORDER_NUMBER}</span>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <span>Date</span>
            <span>{dateLabel}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span>Type</span>
            <span>{settings.defaultOrderType === 'DINE_IN' ? 'Dine-in' : settings.defaultOrderType === 'TAKEAWAY' ? 'Takeaway' : 'Delivery'}</span>
          </div>
          {draft.showCustomerOnReceipt && (
            <div className="flex justify-between gap-3">
              <span>Customer</span>
              <span>Alice Johnson</span>
            </div>
          )}
        </section>

        <section className="border-b border-dashed border-forest-900/25 py-3">
          <div className="flex justify-between font-bold uppercase tracking-wide opacity-60">
            <span>Item</span>
            <span>Amount</span>
          </div>
          <ul className="mt-2 space-y-1.5">
            {SAMPLE_ITEMS.map((item) => (
              <li key={item.name} className="flex justify-between gap-3">
                <span>
                  {item.quantity} × {item.name}
                </span>
                <span>{money(item.lineTotal)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-1 border-b border-dashed border-forest-900/25 py-3">
          <div className="flex justify-between gap-3">
            <span>Subtotal</span>
            <span>{money(fromCents(subtotalCents))}</span>
          </div>
          {showService && (
            <div className="flex justify-between gap-3">
              <span>
                Service charge ({Number(settings.serviceChargePct).toFixed(1)}%)
              </span>
              <span>{money(fromCents(serviceCents))}</span>
            </div>
          )}
          {showTax && (
            <div className="flex justify-between gap-3">
              <span>
                Tax {settings.taxInclusive ? '(included) ' : ''}(
                {Number(settings.taxPercentage).toFixed(1)}%)
              </span>
              <span>{money(fromCents(rawTaxCents))}</span>
            </div>
          )}
          <div className="mt-2 flex justify-between border-t border-forest-900/25 pt-2 text-[1.1em] font-bold">
            <span>Total</span>
            <span>{money(fromCents(grandTotalCents))}</span>
          </div>
        </section>

        <footer className="pt-3 text-center">
          {footerLines.length > 0 && (
            <div className="whitespace-pre-line opacity-70">
              {footerLines.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>
          )}
          <p className="mt-1.5 opacity-50">Thank you for your order</p>
        </footer>
      </div>
    </div>
  );
}
