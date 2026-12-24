import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  ClipboardList,
  FileText,
  Palette,
  Percent,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  UtensilsCrossed,
} from 'lucide-react';
import {
  CANCELLATION_POLICIES,
  DATE_FORMATS,
  DEFAULT_CURRENCY,
  ORDER_TYPES,
  RECEIPT_PAPER_SIZES,
  TIME_FORMATS,
  WEEKDAYS,
  isSupportedCurrency,
  isValidTimeZone,
  listTimeZones,
  type CancellationPolicy,
  type DateFormat,
  type OpeningDay,
  type OpeningHoursConfig,
  type OrderType,
  type ReceiptPaperSize,
  type SettingsView,
  type TimeFormat,
  type UpdateSettingsInput,
  type Weekday,
} from '@restaurant/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { FormField } from '@/components/ui/FormField';
import { CurrencySelect } from '@/components/ui/CurrencySelect';
import { Spinner } from '@/components/ui/Spinner';
import {
  ReceiptPreview,
  type ReceiptPreviewDraft,
} from '@/components/settings/ReceiptPreview';
import { AppearanceSettings } from '@/components/settings/AppearanceSettings';
import { PrivacySecuritySettings } from '@/components/settings/PrivacySecuritySettings';
import {
  ErrorText,
  SettingsCard,
  SettingsRow,
  Switch,
  ToggleRow,
} from '@/components/settings/SettingsPrimitives';
import { useAppSelector } from '@/store/hooks';
import {
  useGetSettingsQuery,
  useRemoveRestaurantLogoMutation,
  useUpdateSettingsMutation,
  useUploadRestaurantLogoMutation,
} from '@/store/api/settingsApi';
import { extractApiError } from '@/services/api';
import { useToast } from '@/hooks/useToast';
import { ORDER_TYPE_LABELS } from '@/constants/order';

type SectionId =
  | 'general'
  | 'tax-pricing'
  | 'orders'
  | 'receipts'
  | 'opening-hours'
  | 'privacy-security'
  | 'appearance';
type FieldErrors = Record<string, string>;

interface SectionMeta {
  id: SectionId;
  title: string;
  hubDescription: string;
  description: string;
  icon: typeof Store;
}

const SECTION_META: SectionMeta[] = [
  {
    id: 'general',
    title: 'General',
    hubDescription: 'Restaurant details, base currency, time zone and date formats.',
    description: 'Restaurant details and regional preferences.',
    icon: Store,
  },
  {
    id: 'tax-pricing',
    title: 'Tax & pricing',
    hubDescription: 'Tax, service charge and how prices are calculated at checkout.',
    description: 'Choose how tax and service charge are calculated for new orders.',
    icon: Percent,
  },
  {
    id: 'orders',
    title: 'Orders',
    hubDescription: 'Order types, numbering, cancellation policy and discount limits.',
    description: 'Control order types, order numbers, cancellation rules and discounts.',
    icon: ClipboardList,
  },
  {
    id: 'receipts',
    title: 'Receipts',
    hubDescription: 'Receipt layout, content, paper size and print behaviour.',
    description: 'Set what appears on printed receipts and how they print.',
    icon: FileText,
  },
  {
    id: 'opening-hours',
    title: 'Opening hours',
    hubDescription: 'Weekly schedule, split shifts and temporary closure.',
    description: 'Set weekly hours, split shifts and a temporary closure.',
    icon: Clock,
  },
  {
    id: 'privacy-security',
    title: 'Privacy & Security',
    hubDescription: 'Manage your account password, email address and security preferences.',
    description: 'Manage your account password, email address and security preferences.',
    icon: ShieldCheck,
  },
  {
    id: 'appearance',
    title: 'Appearance',
    hubDescription: 'Customize how OrderRail looks across your application.',
    description: 'Customize how OrderRail looks across your application.',
    icon: Palette,
  },
];

const ACCOUNT_SECTION_IDS: SectionId[] = ['privacy-security', 'appearance'];

const DAY_LABELS: Record<Weekday, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

const ORDER_TYPE_KEYS: Record<OrderType, keyof OrdersDraft> = {
  DINE_IN: 'orderTypeDineIn',
  TAKEAWAY: 'orderTypeTakeaway',
  DELIVERY: 'orderTypeDelivery',
};

const SERVICE_CHARGE_KEYS: Record<
  OrderType,
  'serviceChargeDineIn' | 'serviceChargeTakeaway' | 'serviceChargeDelivery'
> = {
  DINE_IN: 'serviceChargeDineIn',
  TAKEAWAY: 'serviceChargeTakeaway',
  DELIVERY: 'serviceChargeDelivery',
};

const ORDER_TYPE_DESCRIPTIONS: Record<OrderType, string> = {
  DINE_IN: 'Guests eat in the restaurant. A table can be attached to the order.',
  TAKEAWAY: 'Guests collect the order from the counter.',
  DELIVERY: 'Orders sent to a customer address.',
};

const PAPER_LABELS: Record<ReceiptPaperSize, { title: string; description: string }> = {
  '58mm': { title: '58 mm', description: 'Compact thermal roll' },
  '80mm': { title: '80 mm', description: 'Standard thermal roll' },
  A4: { title: 'A4', description: 'Full-page sheet' },
};

const PERCENT_PATTERN = /^\d{1,3}(\.\d{1,2})?$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface GeneralDraft {
  name: string;
  email: string;
  phone: string;
  address: string;
  currency: string;
  timezone: string;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
}

interface PricingDraft {
  taxEnabled: boolean;
  taxInclusive: boolean;
  taxPercentage: string;
  serviceChargeEnabled: boolean;
  serviceChargePct: string;
  serviceChargeDineIn: boolean;
  serviceChargeTakeaway: boolean;
  serviceChargeDelivery: boolean;
}

interface OrdersDraft {
  orderNumberPrefix: string;
  orderTypeDineIn: boolean;
  orderTypeTakeaway: boolean;
  orderTypeDelivery: boolean;
  defaultOrderType: OrderType;
  cancellationEnabled: boolean;
  cancellationPolicy: CancellationPolicy;
  discountEnabled: boolean;
  maxDiscountPercent: string;
}

type ReceiptDraft = ReceiptPreviewDraft;

function toGeneral(view: SettingsView): GeneralDraft {
  return {
    name: view.restaurant.name,
    email: view.restaurant.email ?? '',
    phone: view.restaurant.phone ?? '',
    address: view.restaurant.address ?? '',
    currency: view.restaurant.currency || DEFAULT_CURRENCY,
    timezone: view.settings.timezone,
    dateFormat: view.settings.dateFormat,
    timeFormat: view.settings.timeFormat,
  };
}

function toPricing(view: SettingsView): PricingDraft {
  return {
    taxEnabled: view.settings.taxEnabled,
    taxInclusive: view.settings.taxInclusive,
    taxPercentage: view.settings.taxPercentage,
    serviceChargeEnabled: view.settings.serviceChargeEnabled,
    serviceChargePct: view.settings.serviceChargePct,
    serviceChargeDineIn: view.settings.serviceChargeDineIn,
    serviceChargeTakeaway: view.settings.serviceChargeTakeaway,
    serviceChargeDelivery: view.settings.serviceChargeDelivery,
  };
}

function toOrders(view: SettingsView): OrdersDraft {
  return {
    orderNumberPrefix: view.settings.orderNumberPrefix,
    orderTypeDineIn: view.settings.orderTypeDineIn,
    orderTypeTakeaway: view.settings.orderTypeTakeaway,
    orderTypeDelivery: view.settings.orderTypeDelivery,
    defaultOrderType: view.settings.defaultOrderType,
    cancellationEnabled: view.settings.cancellationEnabled,
    cancellationPolicy: view.settings.cancellationPolicy,
    discountEnabled: view.settings.discountEnabled,
    maxDiscountPercent: view.settings.maxDiscountPercent ?? '',
  };
}

function toReceipt(view: SettingsView): ReceiptDraft {
  return {
    receiptHeader: view.settings.receiptHeader ?? '',
    receiptFooter: view.settings.receiptFooter ?? '',
    showLogoOnReceipt: view.settings.showLogoOnReceipt,
    showTaxOnReceipt: view.settings.showTaxOnReceipt,
    showServiceChargeOnReceipt: view.settings.showServiceChargeOnReceipt,
    showCustomerOnReceipt: view.settings.showCustomerOnReceipt,
    showOrderNumberOnReceipt: view.settings.showOrderNumberOnReceipt,
    receiptPaperSize: view.settings.receiptPaperSize,
    autoPrintReceipt: view.settings.autoPrintReceipt,
  };
}

function createEmptyHours(): OpeningHoursConfig {
  const days = {} as Record<Weekday, OpeningDay>;
  for (const day of WEEKDAYS) {
    days[day] = { enabled: false, shifts: [] };
  }
  return { days, temporarilyClosed: false };
}

function toOpeningHours(view: SettingsView): OpeningHoursConfig {
  const raw = view.settings.openingHours;
  if (!raw) return createEmptyHours();
  const days = {} as Record<Weekday, OpeningDay>;
  for (const day of WEEKDAYS) {
    days[day] = {
      enabled: raw.days[day].enabled,
      shifts: raw.days[day].shifts.map((shift) => ({ ...shift })),
    };
  }
  return { days, temporarilyClosed: raw.temporarilyClosed };
}

function percentageError(value: string): string | null {
  const trimmed = value.trim();
  if (!PERCENT_PATTERN.test(trimmed)) return 'Enter a valid percentage (e.g. 10 or 7.5).';
  if (Number.parseFloat(trimmed) > 100) return 'Percentage cannot be more than 100.';
  return null;
}

function minutesOf(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function validateOpeningHours(config: OpeningHoursConfig): FieldErrors {
  const next: FieldErrors = {};
  for (const day of WEEKDAYS) {
    const schedule = config.days[day];
    if (!schedule.enabled) continue;
    if (schedule.shifts.length === 0) {
      next[`hours.${day}`] = 'Add at least one shift, or mark this day as closed.';
      continue;
    }
    const ranges: { index: number; start: number; end: number }[] = [];
    schedule.shifts.forEach((shift, index) => {
      const key = `hours.${day}.${index}`;
      const openOk = TIME_PATTERN.test(shift.open);
      const closeOk = TIME_PATTERN.test(shift.close);
      if (!openOk) next[`${key}.open`] = 'Choose an opening time.';
      if (!closeOk) next[`${key}.close`] = 'Choose a closing time.';
      if (!openOk || !closeOk) return;
      if (shift.open === shift.close) {
        next[`${key}.open`] = 'Opening and closing times must be different.';
        return;
      }
      const start = minutesOf(shift.open);
      let end = minutesOf(shift.close);
      if (end <= start) end += 24 * 60;
      ranges.push({ index, start, end });
    });
    const sorted = [...ranges].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].start < sorted[i - 1].end) {
        const key = `hours.${day}.${sorted[i].index}.open`;
        if (!next[key]) next[key] = 'This shift overlaps another shift on the same day.';
      }
    }
  }
  return next;
}

export function SettingsPage() {
  const toast = useToast();
  const currentUser = useAppSelector((state) => state.auth.user);
  const canManageSettings = currentUser?.permissions.includes('SETTINGS_READ') ?? false;
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSection = searchParams.get('section');
  const sectionMeta = canManageSettings
    ? SECTION_META
    : SECTION_META.filter((meta) => ACCOUNT_SECTION_IDS.includes(meta.id));
  const activeMeta = sectionMeta.find((meta) => meta.id === rawSection) ?? null;
  const activeSection = activeMeta?.id ?? null;
  const isAccountSection = activeSection !== null && ACCOUNT_SECTION_IDS.includes(activeSection);

  const { data, isLoading, isError, refetch } = useGetSettingsQuery(undefined, {
    skip: !canManageSettings || isAccountSection,
  });
  const [updateSettings, { isLoading: saving }] = useUpdateSettingsMutation();
  const [uploadRestaurantLogo, { isLoading: logoUploading }] = useUploadRestaurantLogoMutation();
  const [removeRestaurantLogo, { isLoading: logoRemoving }] = useRemoveRestaurantLogoMutation();

  const [general, setGeneral] = useState<GeneralDraft | null>(null);
  const [pricing, setPricing] = useState<PricingDraft | null>(null);
  const [orders, setOrders] = useState<OrdersDraft | null>(null);
  const [receipt, setReceipt] = useState<ReceiptDraft | null>(null);
  const [openingHours, setOpeningHours] = useState<OpeningHoursConfig | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const timeZoneOptions = useMemo(() => {
    const zones = listTimeZones();
    const current = general?.timezone;
    if (current && !zones.includes(current)) return [current, ...zones];
    return zones;
  }, [general?.timezone]);

  function syncAll(view: SettingsView) {
    setGeneral(toGeneral(view));
    setPricing(toPricing(view));
    setOrders(toOrders(view));
    setReceipt(toReceipt(view));
    setOpeningHours(toOpeningHours(view));
  }

  useEffect(() => {
    if (data) {
      syncAll(data);
      setLogoUrl(data.restaurant.logoUrl);
      setLogoError(null);
    }
  }, [data]);

  useEffect(() => {
    document.querySelector('main')?.scrollTo({ top: 0 });
    setErrors({});
    setFormError(null);
  }, [activeSection]);

  const clearFieldError = (key: string) => {
    setErrors((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const clearDayErrors = (day: Weekday) => {
    setErrors((previous) => {
      const next: FieldErrors = {};
      let changed = false;
      for (const [key, value] of Object.entries(previous)) {
        if (key.startsWith(`hours.${day}`)) {
          changed = true;
        } else {
          next[key] = value;
        }
      }
      return changed ? next : previous;
    });
  };

  function updateGeneral<K extends keyof GeneralDraft>(key: K, value: GeneralDraft[K]) {
    setGeneral((previous) => (previous ? { ...previous, [key]: value } : previous));
    clearFieldError(key);
  }

  function updatePricing<K extends keyof PricingDraft>(key: K, value: PricingDraft[K]) {
    setPricing((previous) => (previous ? { ...previous, [key]: value } : previous));
    clearFieldError(key);
    if (key.startsWith('serviceCharge')) clearFieldError('serviceChargeTypes');
  }

  function updateOrders<K extends keyof OrdersDraft>(key: K, value: OrdersDraft[K]) {
    setOrders((previous) => (previous ? { ...previous, [key]: value } : previous));
    clearFieldError(key);
  }

  function updateReceipt<K extends keyof ReceiptDraft>(key: K, value: ReceiptDraft[K]) {
    setReceipt((previous) => (previous ? { ...previous, [key]: value } : previous));
    clearFieldError(key);
  }

  function toggleOrderType(type: OrderType, enabled: boolean) {
    if (!orders) return;
    const key = ORDER_TYPE_KEYS[type];
    const next = { ...orders, [key]: enabled };
    const enabledTypes = ORDER_TYPES.filter((candidate) => Boolean(next[ORDER_TYPE_KEYS[candidate]]));
    if (enabledTypes.length > 0 && !enabledTypes.includes(next.defaultOrderType)) {
      next.defaultOrderType = enabledTypes[0];
    }
    setOrders(next);
    clearFieldError('orderTypes');
    clearFieldError('defaultOrderType');
  }

  function updateDay(day: Weekday, updater: (current: OpeningDay) => OpeningDay) {
    setOpeningHours((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        days: { ...previous.days, [day]: updater(previous.days[day]) },
      };
    });
    clearDayErrors(day);
  }

  function toggleDay(day: Weekday, enabled: boolean) {
    updateDay(day, (current) => ({
      enabled,
      shifts:
        enabled && current.shifts.length === 0
          ? [{ open: '09:00', close: '22:00' }]
          : current.shifts,
    }));
  }

  function addShift(day: Weekday) {
    updateDay(day, (current) => ({
      ...current,
      shifts:
        current.shifts.length >= 4
          ? current.shifts
          : [...current.shifts, { open: '17:00', close: '22:00' }],
    }));
  }

  function removeShift(day: Weekday, index: number) {
    updateDay(day, (current) => ({
      ...current,
      shifts: current.shifts.filter((_, shiftIndex) => shiftIndex !== index),
    }));
  }

  function updateShift(day: Weekday, index: number, field: 'open' | 'close', value: string) {
    updateDay(day, (current) => ({
      ...current,
      shifts: current.shifts.map((shift, shiftIndex) =>
        shiftIndex === index ? { ...shift, [field]: value } : shift,
      ),
    }));
  }

  function resetActiveSection() {
    if (!data || !activeSection) return;
    if (activeSection === 'general') setGeneral(toGeneral(data));
    if (activeSection === 'tax-pricing') setPricing(toPricing(data));
    if (activeSection === 'orders') setOrders(toOrders(data));
    if (activeSection === 'receipts') setReceipt(toReceipt(data));
    if (activeSection === 'opening-hours') setOpeningHours(toOpeningHours(data));
    setErrors({});
    setFormError(null);
  }

  function goToSection(section: SectionId) {
    setSearchParams({ section });
  }

  function goToOverview() {
    setSearchParams({});
  }

  async function handleLogoPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLogoError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setLogoError('Choose a PNG, JPG or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Images must be 2 MB or smaller.');
      return;
    }
    try {
      const updated = await uploadRestaurantLogo(file).unwrap();
      setLogoUrl(updated.restaurant.logoUrl);
      toast.success('Logo saved', 'The new logo is stored for this restaurant.');
    } catch (error) {
      setLogoError(extractApiError(error).message);
    }
  }

  async function handleLogoRemove() {
    setLogoError(null);
    try {
      const updated = await removeRestaurantLogo().unwrap();
      setLogoUrl(updated.restaurant.logoUrl);
      toast.success('Logo removed', 'Receipts and the sidebar use the default mark.');
    } catch (error) {
      setLogoError(extractApiError(error).message);
    }
  }

  function buildGeneralPayload(): { payload?: UpdateSettingsInput; errors: FieldErrors } {
    if (!general) return { errors: {} };
    const next: FieldErrors = {};
    const name = general.name.trim();
    const email = general.email.trim().toLowerCase();
    const phone = general.phone.trim();
    const address = general.address.trim();
    if (!name) next.name = 'Restaurant name is required.';
    else if (name.length > 120) next.name = 'Name must be at most 120 characters.';
    if (email && !EMAIL_PATTERN.test(email)) next.email = 'Enter a valid email address.';
    if (phone.length > 40) next.phone = 'Phone must be at most 40 characters.';
    if (address.length > 300) next.address = 'Address must be at most 300 characters.';
    if (!isSupportedCurrency(general.currency)) next.currency = 'Select a supported currency.';
    if (!isValidTimeZone(general.timezone)) next.timezone = 'Select a supported time zone.';
    if (!(DATE_FORMATS as readonly string[]).includes(general.dateFormat)) {
      next.dateFormat = 'Select a date format.';
    }
    if (!(TIME_FORMATS as readonly string[]).includes(general.timeFormat)) {
      next.timeFormat = 'Select a time format.';
    }
    if (Object.keys(next).length > 0) return { errors: next };
    return {
      errors: next,
      payload: {
        restaurant: {
          name,
          email: email === '' ? null : email,
          phone: phone === '' ? null : phone,
          address: address === '' ? null : address,
          currency: general.currency,
        },
        settings: {
          timezone: general.timezone,
          dateFormat: general.dateFormat,
          timeFormat: general.timeFormat,
        },
      },
    };
  }

  function buildPricingPayload(): { payload?: UpdateSettingsInput; errors: FieldErrors } {
    if (!pricing) return { errors: {} };
    const next: FieldErrors = {};
    const taxError = percentageError(pricing.taxPercentage);
    if (taxError) next.taxPercentage = taxError;
    const serviceError = percentageError(pricing.serviceChargePct);
    if (serviceError) next.serviceChargePct = serviceError;
    if (
      pricing.serviceChargeEnabled &&
      !pricing.serviceChargeDineIn &&
      !pricing.serviceChargeTakeaway &&
      !pricing.serviceChargeDelivery
    ) {
      next.serviceChargeTypes = 'Select at least one order type for the service charge.';
    }
    if (Object.keys(next).length > 0) return { errors: next };
    return {
      errors: next,
      payload: {
        settings: {
          taxEnabled: pricing.taxEnabled,
          taxInclusive: pricing.taxInclusive,
          taxPercentage: pricing.taxPercentage.trim(),
          serviceChargeEnabled: pricing.serviceChargeEnabled,
          serviceChargePct: pricing.serviceChargePct.trim(),
          serviceChargeDineIn: pricing.serviceChargeDineIn,
          serviceChargeTakeaway: pricing.serviceChargeTakeaway,
          serviceChargeDelivery: pricing.serviceChargeDelivery,
        },
      },
    };
  }

  function buildOrdersPayload(): { payload?: UpdateSettingsInput; errors: FieldErrors } {
    if (!orders) return { errors: {} };
    const next: FieldErrors = {};
    const prefix = orders.orderNumberPrefix.trim();
    if (!prefix) next.orderNumberPrefix = 'Order number prefix is required.';
    else if (prefix.length > 12) next.orderNumberPrefix = 'Prefix must be at most 12 characters.';
    const enabledTypes = ORDER_TYPES.filter((type) => Boolean(orders[ORDER_TYPE_KEYS[type]]));
    if (enabledTypes.length === 0) next.orderTypes = 'Enable at least one order type.';
    if (!enabledTypes.includes(orders.defaultOrderType)) {
      next.defaultOrderType = 'Choose an enabled order type as the default.';
    }
    const maxDiscount = orders.maxDiscountPercent.trim();
    if (maxDiscount !== '') {
      const maxError = percentageError(maxDiscount);
      if (maxError) next.maxDiscountPercent = maxError;
    }
    if (Object.keys(next).length > 0) return { errors: next };
    return {
      errors: next,
      payload: {
        settings: {
          orderNumberPrefix: prefix,
          orderTypeDineIn: orders.orderTypeDineIn,
          orderTypeTakeaway: orders.orderTypeTakeaway,
          orderTypeDelivery: orders.orderTypeDelivery,
          defaultOrderType: orders.defaultOrderType,
          cancellationEnabled: orders.cancellationEnabled,
          cancellationPolicy: orders.cancellationPolicy,
          discountEnabled: orders.discountEnabled,
          maxDiscountPercent: maxDiscount === '' ? null : maxDiscount,
        },
      },
    };
  }

  function buildReceiptPayload(): { payload?: UpdateSettingsInput; errors: FieldErrors } {
    if (!receipt) return { errors: {} };
    const next: FieldErrors = {};
    const header = receipt.receiptHeader.trim();
    const footer = receipt.receiptFooter.trim();
    if (header.length > 1000) next.receiptHeader = 'Receipt header must be at most 1000 characters.';
    if (footer.length > 1000) next.receiptFooter = 'Receipt footer must be at most 1000 characters.';
    if (!(RECEIPT_PAPER_SIZES as readonly string[]).includes(receipt.receiptPaperSize)) {
      next.receiptPaperSize = 'Choose a paper size.';
    }
    if (Object.keys(next).length > 0) return { errors: next };
    return {
      errors: next,
      payload: {
        settings: {
          receiptHeader: header === '' ? null : header,
          receiptFooter: footer === '' ? null : footer,
          showLogoOnReceipt: receipt.showLogoOnReceipt,
          showTaxOnReceipt: receipt.showTaxOnReceipt,
          showServiceChargeOnReceipt: receipt.showServiceChargeOnReceipt,
          showCustomerOnReceipt: receipt.showCustomerOnReceipt,
          showOrderNumberOnReceipt: receipt.showOrderNumberOnReceipt,
          receiptPaperSize: receipt.receiptPaperSize,
          autoPrintReceipt: receipt.autoPrintReceipt,
        },
      },
    };
  }

  function buildOpeningHoursPayload(): { payload?: UpdateSettingsInput; errors: FieldErrors } {
    if (!openingHours) return { errors: {} };
    const next = validateOpeningHours(openingHours);
    if (Object.keys(next).length > 0) return { errors: next };
    const days = {} as Record<Weekday, OpeningDay>;
    for (const day of WEEKDAYS) {
      const schedule = openingHours.days[day];
      days[day] = {
        enabled: schedule.enabled,
        shifts: schedule.enabled
          ? schedule.shifts.map((shift) => ({ open: shift.open.trim(), close: shift.close.trim() }))
          : [],
      };
    }
    return {
      errors: next,
      payload: {
        settings: {
          openingHours: { days, temporarilyClosed: openingHours.temporarilyClosed },
        },
      },
    };
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeSection) return;
    setFormError(null);
    setErrors({});
    const result =
      activeSection === 'general'
        ? buildGeneralPayload()
        : activeSection === 'tax-pricing'
          ? buildPricingPayload()
          : activeSection === 'orders'
            ? buildOrdersPayload()
            : activeSection === 'receipts'
              ? buildReceiptPayload()
              : buildOpeningHoursPayload();
    if (!result.payload) {
      setErrors(result.errors);
      setFormError('Check the highlighted fields and try again.');
      return;
    }
    try {
      const updated = await updateSettings(result.payload).unwrap();
      syncAll(updated);
      setLogoUrl(updated.restaurant.logoUrl);
      setErrors({});
      toast.success(
        `${activeMeta?.title ?? 'Settings'} saved`,
        'The changes apply to new orders, receipts and screens that use this configuration.',
      );
    } catch (error) {
      const message = extractApiError(error).message;
      setFormError(message);
      toast.error('Could not save settings', message);
    }
  }

  const overviewList = (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-3xl border border-forest-900/[0.08] bg-cream shadow-card">
        <ul className="divide-y divide-forest-900/[0.06]">
          {sectionMeta.map((section) => {
            const Icon = section.icon;
            return (
              <li key={section.id}>
                <button
                  type="button"
                  onClick={() => goToSection(section.id)}
                  className="group flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-clay-50/60 focus:outline-none focus-visible:bg-clay-50/60 sm:px-6 sm:py-5"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-clay-50 text-clay-600 ring-1 ring-clay-100 transition group-hover:bg-clay-500 group-hover:text-white group-hover:ring-clay-500">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold tracking-tight text-forest-950">
                      {section.title}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-forest-900/55">
                      {section.hubDescription}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-5 w-5 shrink-0 text-clay-500 transition group-hover:translate-x-0.5 group-hover:text-clay-600"
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="px-1 text-xs leading-relaxed text-forest-900/45">
        Menu, inventory, tables, employees, customers and reports have their own modules in the
        sidebar. This page only controls restaurant-wide configuration.
      </p>
    </div>
  );

  if (isAccountSection) {
    return (
      <div>
        <div className="mb-5 flex items-start gap-3">
          <button
            type="button"
            onClick={goToOverview}
            aria-label="Back to settings"
            title="Back to settings"
            className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-forest-900/[0.08] bg-cream text-forest-900/60 shadow-card transition hover:border-clay-200 hover:bg-clay-50 hover:text-clay-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-clay-500/40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-forest-950 md:text-[1.7rem]">
              {activeMeta?.title}
            </h1>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">
              {activeMeta?.description}
            </p>
          </div>
        </div>
        {activeSection === 'privacy-security' ? (
          <PrivacySecuritySettings />
        ) : (
          <AppearanceSettings />
        )}
      </div>
    );
  }

  if (!canManageSettings) {
    return (
      <div>
        <PageHeader
          title="Restaurant settings"
          description="Manage your restaurant details, pricing, orders, receipts and hours."
        />
        {overviewList}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6 text-forest-400" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-sm text-forest-900/60">Could not load restaurant settings.</p>
        <button type="button" className="btn-secondary" onClick={() => refetch()}>
          Retry
        </button>
      </div>
    );
  }

  if (!data || !general || !pricing || !orders || !receipt || !openingHours) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6 text-forest-400" />
      </div>
    );
  }

  const enabledOrderTypes = ORDER_TYPES.filter((type) => Boolean(orders[ORDER_TYPE_KEYS[type]]));
  const anyOrderTypeEnabled = enabledOrderTypes.length > 0;

  return (
    <div>
      {activeMeta ? (
        <div className="mb-5 flex items-start gap-3">
          <button
            type="button"
            onClick={goToOverview}
            aria-label="Back to settings"
            title="Back to settings"
            className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-forest-900/[0.08] bg-cream text-forest-900/60 shadow-card transition hover:border-clay-200 hover:bg-clay-50 hover:text-clay-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-clay-500/40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-forest-950 md:text-[1.7rem]">
              {activeMeta.title}
            </h1>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">
              {activeMeta.description}
            </p>
          </div>
        </div>
      ) : (
        <PageHeader
          title="Restaurant settings"
          description="Manage your restaurant details, pricing, orders, receipts and hours."
        />
      )}

      {!activeMeta ? (
        overviewList
      ) : (
        <div className="min-w-0">
          <form id="settings-section-form" onSubmit={handleSave} noValidate className="space-y-5">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>{formError}</p>
                </div>
              )}

              {activeSection === 'general' && (
                <section className="overflow-hidden rounded-3xl border border-forest-900/[0.08] bg-cream shadow-card">
                  <div className="grid gap-5 px-5 py-6 sm:px-6 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)] lg:gap-8">
                    <div>
                      <h2 className="text-base font-bold tracking-tight text-forest-950">
                        Restaurant icon
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-forest-900/55">
                        Shown beside your restaurant name in the sidebar.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-start gap-5 sm:gap-8">
                      <span
                        className={`flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl ${
                          logoUrl
                            ? 'border border-forest-900/10 bg-cream'
                            : 'border border-dashed border-forest-900/20 bg-paper/40'
                        }`}
                      >
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt="Restaurant logo"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <UtensilsCrossed
                            className="h-6 w-6 text-forest-900/25"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={logoUploading || logoRemoving}
                            onClick={() => logoInputRef.current?.click()}
                          >
                            {logoUploading ? (
                              <Spinner className="h-4 w-4" />
                            ) : (
                              <Upload className="h-4 w-4" aria-hidden="true" />
                            )}
                            {logoUrl ? 'Replace icon' : 'Upload icon'}
                          </button>
                          {logoUrl && (
                            <button
                              type="button"
                              className="btn-secondary text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                              disabled={logoUploading || logoRemoving}
                              onClick={handleLogoRemove}
                            >
                              {logoRemoving ? <Spinner className="h-4 w-4" /> : null}
                              Remove
                            </button>
                          )}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-forest-900/50">
                          PNG, JPG or WebP up to 2 MB. Saved for this restaurant and used in the
                          sidebar and on receipts.
                        </p>
                        {logoError && (
                          <p role="alert" className="mt-2 text-xs font-medium text-red-600">
                            {logoError}
                          </p>
                        )}
                      </div>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        aria-label="Upload restaurant logo"
                        onChange={handleLogoPick}
                      />
                    </div>
                  </div>

                  <div className="grid gap-5 border-t border-forest-900/[0.06] px-5 py-6 sm:px-6 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)] lg:gap-8">
                    <div>
                      <h2 className="text-base font-bold tracking-tight text-forest-950">
                        Contact details
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-forest-900/55">
                        How customers can reach you.
                      </p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      <FormField label="Restaurant name" htmlFor="s-name" error={errors.name} required>
                        <input
                          id="s-name"
                          className="input"
                          value={general.name}
                          onChange={(event) => updateGeneral('name', event.target.value)}
                          maxLength={120}
                          autoComplete="organization"
                        />
                      </FormField>
                      <FormField label="Email" htmlFor="s-email" error={errors.email}>
                        <input
                          id="s-email"
                          type="email"
                          className="input"
                          value={general.email}
                          onChange={(event) => updateGeneral('email', event.target.value)}
                          placeholder="hello@restaurant.com"
                          autoComplete="email"
                        />
                      </FormField>
                      <FormField label="Phone" htmlFor="s-phone" error={errors.phone}>
                        <input
                          id="s-phone"
                          type="tel"
                          className="input"
                          value={general.phone}
                          onChange={(event) => updateGeneral('phone', event.target.value)}
                          maxLength={40}
                          autoComplete="tel"
                        />
                      </FormField>
                      <FormField label="Address" htmlFor="s-address" error={errors.address}>
                        <input
                          id="s-address"
                          className="input"
                          value={general.address}
                          onChange={(event) => updateGeneral('address', event.target.value)}
                          maxLength={300}
                          autoComplete="street-address"
                        />
                      </FormField>
                    </div>
                  </div>

                  <div className="grid gap-5 border-t border-forest-900/[0.06] px-5 py-6 sm:px-6 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)] lg:gap-8">
                    <div>
                      <h2 className="text-base font-bold tracking-tight text-forest-950">
                        Region
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-forest-900/55">
                        Currency and how dates appear.
                      </p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      <FormField
                        label="Base currency"
                        htmlFor="s-currency"
                        error={errors.currency}
                        hint="Used for prices, orders, receipts and reports."
                        required
                      >
                        <CurrencySelect
                          id="s-currency"
                          value={general.currency || DEFAULT_CURRENCY}
                          onChange={(code) => updateGeneral('currency', code)}
                          invalid={Boolean(errors.currency)}
                        />
                      </FormField>
                      <FormField
                        label="Time zone"
                        htmlFor="s-timezone"
                        error={errors.timezone}
                        hint="Used for dates, times and opening hours."
                        required
                      >
                        <select
                          id="s-timezone"
                          className="input"
                          value={general.timezone}
                          onChange={(event) => updateGeneral('timezone', event.target.value)}
                        >
                          {timeZoneOptions.map((zone) => (
                            <option key={zone} value={zone}>
                              {zone}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      <FormField
                        label="Date format"
                        htmlFor="s-date-format"
                        error={errors.dateFormat}
                        required
                      >
                        <select
                          id="s-date-format"
                          className="input"
                          value={general.dateFormat}
                          onChange={(event) =>
                            updateGeneral('dateFormat', event.target.value as DateFormat)
                          }
                        >
                          {DATE_FORMATS.map((format) => (
                            <option key={format} value={format}>
                              {format}
                            </option>
                          ))}
                        </select>
                      </FormField>
                      <FormField
                        label="Time format"
                        htmlFor="s-time-format"
                        error={errors.timeFormat}
                        required
                      >
                        <select
                          id="s-time-format"
                          className="input"
                          value={general.timeFormat}
                          onChange={(event) =>
                            updateGeneral('timeFormat', event.target.value as TimeFormat)
                          }
                        >
                          {TIME_FORMATS.map((format) => (
                            <option key={format} value={format}>
                              {format === '12h' ? '12-hour (1:30 PM)' : '24-hour (13:30)'}
                            </option>
                          ))}
                        </select>
                      </FormField>
                    </div>
                  </div>
                </section>
              )}

              {activeSection === 'tax-pricing' && (
                <SettingsCard>
                  <SettingsRow
                    title="Tax"
                    description="Control tax on new orders and whether menu prices include tax."
                    divided={false}
                  >
                    <div className="space-y-4">
                      <ToggleRow
                        label="Enable tax"
                        description="When off, new orders calculate zero tax."
                        checked={pricing.taxEnabled}
                        onChange={(checked) => updatePricing('taxEnabled', checked)}
                      />
                      <div
                        className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${pricing.taxEnabled ? '' : 'opacity-60'}`}
                      >
                        <FormField
                          label="Default tax percentage"
                          htmlFor="s-tax"
                          error={errors.taxPercentage}
                          hint="Used for menu items that do not have their own tax rate."
                          required={pricing.taxEnabled}
                        >
                          <div className="relative">
                            <input
                              id="s-tax"
                              className="input pr-8"
                              inputMode="decimal"
                              placeholder="e.g. 10"
                              disabled={!pricing.taxEnabled}
                              value={pricing.taxPercentage}
                              onChange={(event) =>
                                updatePricing('taxPercentage', event.target.value)
                              }
                            />
                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-forest-900/40">
                              %
                            </span>
                          </div>
                        </FormField>
                      </div>
                      <div>
                        <p className="mb-2 text-sm font-medium text-slate-700">Tax calculation</p>
                        <div
                          className={`grid gap-3 sm:grid-cols-2 ${pricing.taxEnabled ? '' : 'opacity-60'}`}
                          role="radiogroup"
                          aria-label="Tax calculation"
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={!pricing.taxInclusive}
                            disabled={!pricing.taxEnabled}
                            onClick={() => updatePricing('taxInclusive', false)}
                            className={`rounded-xl border p-4 text-left transition disabled:cursor-not-allowed ${
                              !pricing.taxInclusive
                                ? 'border-clay-500 bg-clay-50 ring-1 ring-clay-500/25'
                                : 'border-forest-900/10 bg-cream hover:border-clay-300'
                            }`}
                          >
                            <span className="flex items-center gap-2 text-sm font-semibold text-forest-950">
                              <span
                                className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                                  !pricing.taxInclusive
                                    ? 'border-clay-500 bg-clay-500'
                                    : 'border-forest-900/25'
                                }`}
                              >
                                {!pricing.taxInclusive && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                )}
                              </span>
                              Prices exclude tax
                            </span>
                            <span className="mt-1 block pl-6 text-xs leading-relaxed text-forest-900/55">
                              Tax is added to the subtotal at checkout.
                            </span>
                          </button>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={pricing.taxInclusive}
                            disabled={!pricing.taxEnabled}
                            onClick={() => updatePricing('taxInclusive', true)}
                            className={`rounded-xl border p-4 text-left transition disabled:cursor-not-allowed ${
                              pricing.taxInclusive
                                ? 'border-clay-500 bg-clay-50 ring-1 ring-clay-500/25'
                                : 'border-forest-900/10 bg-cream hover:border-clay-300'
                            }`}
                          >
                            <span className="flex items-center gap-2 text-sm font-semibold text-forest-950">
                              <span
                                className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                                  pricing.taxInclusive
                                    ? 'border-clay-500 bg-clay-500'
                                    : 'border-forest-900/25'
                                }`}
                              >
                                {pricing.taxInclusive && (
                                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                )}
                              </span>
                              Prices include tax
                            </span>
                            <span className="mt-1 block pl-6 text-xs leading-relaxed text-forest-900/55">
                              Tax is already inside the menu price and is not added again.
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </SettingsRow>

                  <SettingsRow
                    title="Service charge"
                    description="Add a service charge to the subtotal for selected order types."
                  >
                    <div className="space-y-4">
                      <ToggleRow
                        label="Enable service charge"
                        description="When off, no service charge is added to new orders."
                        checked={pricing.serviceChargeEnabled}
                        onChange={(checked) => updatePricing('serviceChargeEnabled', checked)}
                      />
                      <div
                        className={`space-y-4 ${pricing.serviceChargeEnabled ? '' : 'opacity-60'}`}
                      >
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                          <FormField
                            label="Service charge percentage"
                            htmlFor="s-service"
                            error={errors.serviceChargePct}
                            required={pricing.serviceChargeEnabled}
                          >
                            <div className="relative">
                              <input
                                id="s-service"
                                className="input pr-8"
                                inputMode="decimal"
                                placeholder="e.g. 5"
                                disabled={!pricing.serviceChargeEnabled}
                                value={pricing.serviceChargePct}
                                onChange={(event) =>
                                  updatePricing('serviceChargePct', event.target.value)
                                }
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-forest-900/40">
                                %
                              </span>
                            </div>
                          </FormField>
                        </div>
                        <fieldset>
                          <legend className="mb-2 text-sm font-medium text-slate-700">
                            Apply service charge to
                          </legend>
                          <div className="grid gap-2 sm:grid-cols-3">
                            {ORDER_TYPES.map((type) => (
                              <label
                                key={type}
                                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border border-forest-900/10 bg-cream px-3.5 py-3 text-sm font-medium text-forest-900/80 transition hover:border-clay-300 ${
                                  pricing.serviceChargeEnabled ? '' : 'cursor-not-allowed'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  className="checkbox"
                                  disabled={!pricing.serviceChargeEnabled}
                                  checked={pricing[SERVICE_CHARGE_KEYS[type]]}
                                  onChange={(event) =>
                                    updatePricing(SERVICE_CHARGE_KEYS[type], event.target.checked)
                                  }
                                />
                                {ORDER_TYPE_LABELS[type]}
                              </label>
                            ))}
                          </div>
                          <ErrorText message={errors.serviceChargeTypes} />
                        </fieldset>
                      </div>
                    </div>
                  </SettingsRow>
                </SettingsCard>
              )}

              {activeSection === 'orders' && (
                <SettingsCard>
                  <SettingsRow
                    title="Order numbering"
                    description="New orders use this prefix. Existing order numbers do not change."
                    divided={false}
                  >
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      <FormField
                        label="Order number prefix"
                        htmlFor="s-prefix"
                        error={errors.orderNumberPrefix}
                        hint="For example, ORD gives ORD000123."
                        required
                      >
                        <input
                          id="s-prefix"
                          className="input uppercase"
                          value={orders.orderNumberPrefix}
                          onChange={(event) =>
                            updateOrders('orderNumberPrefix', event.target.value.toUpperCase())
                          }
                          maxLength={12}
                        />
                      </FormField>
                    </div>
                  </SettingsRow>

                  <SettingsRow
                    title="Order types"
                    description="Choose which order types staff can create in the POS."
                  >
                    <div className="space-y-4">
                      <div className="divide-y divide-forest-900/[0.06]">
                        {ORDER_TYPES.map((type) => (
                          <ToggleRow
                            key={type}
                            label={`${ORDER_TYPE_LABELS[type]} orders`}
                            description={ORDER_TYPE_DESCRIPTIONS[type]}
                            checked={Boolean(orders[ORDER_TYPE_KEYS[type]])}
                            onChange={(checked) => toggleOrderType(type, checked)}
                          />
                        ))}
                      </div>
                      <ErrorText message={errors.orderTypes} />
                      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        <FormField
                          label="Default order type"
                          htmlFor="s-default-order-type"
                          error={errors.defaultOrderType}
                          hint="Preselected when staff open the POS."
                        >
                          <select
                            id="s-default-order-type"
                            className="input"
                            disabled={!anyOrderTypeEnabled}
                            value={
                              enabledOrderTypes.includes(orders.defaultOrderType)
                                ? orders.defaultOrderType
                                : ''
                            }
                            onChange={(event) =>
                              updateOrders('defaultOrderType', event.target.value as OrderType)
                            }
                          >
                            {enabledOrderTypes.length === 0 && (
                              <option value="">No order types enabled</option>
                            )}
                            {enabledOrderTypes.map((type) => (
                              <option key={type} value={type}>
                                {ORDER_TYPE_LABELS[type]}
                              </option>
                            ))}
                          </select>
                        </FormField>
                      </div>
                    </div>
                  </SettingsRow>

                  <SettingsRow
                    title="Cancellation & discounts"
                    description="Set who may cancel orders and whether order-level discounts are allowed."
                  >
                    <div className="space-y-4">
                      <ToggleRow
                        label="Allow order cancellation"
                        description="When off, staff cannot cancel orders even if they have the cancel permission."
                        checked={orders.cancellationEnabled}
                        onChange={(checked) => updateOrders('cancellationEnabled', checked)}
                      />
                      <div
                        className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${orders.cancellationEnabled ? '' : 'opacity-60'}`}
                      >
                        <FormField
                          label="Who can cancel orders"
                          htmlFor="s-cancellation-policy"
                          hint="Staff still need the Cancel orders permission. Cancelling a paid order also needs the refund permission."
                        >
                          <select
                            id="s-cancellation-policy"
                            className="input"
                            disabled={!orders.cancellationEnabled}
                            value={orders.cancellationPolicy}
                            onChange={(event) =>
                              updateOrders(
                                'cancellationPolicy',
                                event.target.value as CancellationPolicy,
                              )
                            }
                          >
                            {CANCELLATION_POLICIES.map((policy) => (
                              <option key={policy} value={policy}>
                                {policy === 'PERMISSION'
                                  ? 'Staff with the cancel permission'
                                  : 'Managers and admins only'}
                              </option>
                            ))}
                          </select>
                        </FormField>
                      </div>
                      <ToggleRow
                        label="Allow order discounts"
                        description="Applies to order-level discounts on new orders."
                        checked={orders.discountEnabled}
                        onChange={(checked) => updateOrders('discountEnabled', checked)}
                      />
                      <div
                        className={`grid gap-4 sm:grid-cols-2 xl:grid-cols-3 ${orders.discountEnabled ? '' : 'opacity-60'}`}
                      >
                        <FormField
                          label="Maximum discount"
                          htmlFor="s-max-discount"
                          error={errors.maxDiscountPercent}
                          hint="Optional. Leave empty for no limit."
                        >
                          <div className="relative">
                            <input
                              id="s-max-discount"
                              className="input pr-8"
                              inputMode="decimal"
                              placeholder="No limit"
                              disabled={!orders.discountEnabled}
                              value={orders.maxDiscountPercent}
                              onChange={(event) =>
                                updateOrders('maxDiscountPercent', event.target.value)
                              }
                            />
                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-forest-900/40">
                              %
                            </span>
                          </div>
                        </FormField>
                      </div>
                    </div>
                  </SettingsRow>
                </SettingsCard>
              )}

              {activeSection === 'receipts' && (
                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
                  <SettingsCard>
                  <SettingsRow
                    title="Receipt layout"
                    description="Add a message at the top or bottom and choose the paper size."
                    divided={false}
                  >
                    <div className="space-y-4">
                      <FormField
                        label="Receipt header"
                        htmlFor="s-receipt-header"
                        error={errors.receiptHeader}
                        hint="Printed at the top of the receipt."
                      >
                        <textarea
                          id="s-receipt-header"
                          className="input"
                          rows={3}
                          placeholder="Thank you for dining with us!"
                          value={receipt.receiptHeader}
                          onChange={(event) =>
                            updateReceipt('receiptHeader', event.target.value)
                          }
                        />
                      </FormField>
                      <FormField
                        label="Receipt footer"
                        htmlFor="s-receipt-footer"
                        error={errors.receiptFooter}
                        hint="Printed at the bottom of the receipt."
                      >
                        <textarea
                          id="s-receipt-footer"
                          className="input"
                          rows={3}
                          placeholder="Visit us again!"
                          value={receipt.receiptFooter}
                          onChange={(event) =>
                            updateReceipt('receiptFooter', event.target.value)
                          }
                        />
                      </FormField>
                      <div>
                        <p className="mb-2 text-sm font-medium text-slate-700">Paper size</p>
                        <div
                          className="grid gap-2.5 sm:grid-cols-3"
                          role="radiogroup"
                          aria-label="Receipt paper size"
                        >
                          {RECEIPT_PAPER_SIZES.map((size) => {
                            const active = receipt.receiptPaperSize === size;
                            return (
                              <button
                                key={size}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => updateReceipt('receiptPaperSize', size)}
                                className={`rounded-xl border p-3.5 text-left transition ${
                                  active
                                    ? 'border-clay-500 bg-clay-50 ring-1 ring-clay-500/25'
                                    : 'border-forest-900/10 bg-cream hover:border-clay-300'
                                }`}
                              >
                                <span className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-bold text-forest-950">
                                    {PAPER_LABELS[size].title}
                                  </span>
                                  {active && (
                                    <Check
                                      className="h-4 w-4 text-clay-600"
                                      aria-hidden="true"
                                    />
                                  )}
                                </span>
                                <span className="mt-0.5 block text-xs text-forest-900/55">
                                  {PAPER_LABELS[size].description}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <ErrorText message={errors.receiptPaperSize} />
                      </div>
                    </div>
                  </SettingsRow>

                  <SettingsRow
                    title="Receipt content"
                    description="Choose which information appears on printed receipts."
                  >
                    <div className="divide-y divide-forest-900/[0.06]">
                      <ToggleRow
                        label="Show restaurant logo"
                        description={
                          logoUrl
                            ? 'Print the uploaded logo at the top of the receipt.'
                            : 'Upload a logo in General settings to show it on receipts.'
                        }
                        checked={receipt.showLogoOnReceipt}
                        onChange={(checked) => updateReceipt('showLogoOnReceipt', checked)}
                      />
                      <ToggleRow
                        label="Show order number"
                        checked={receipt.showOrderNumberOnReceipt}
                        onChange={(checked) => updateReceipt('showOrderNumberOnReceipt', checked)}
                      />
                      <ToggleRow
                        label="Show customer information"
                        description="Print the customer name when the order has one."
                        checked={receipt.showCustomerOnReceipt}
                        onChange={(checked) => updateReceipt('showCustomerOnReceipt', checked)}
                      />
                      <ToggleRow
                        label="Show tax"
                        description="Tax line appears when the order has tax."
                        checked={receipt.showTaxOnReceipt}
                        onChange={(checked) => updateReceipt('showTaxOnReceipt', checked)}
                      />
                      <ToggleRow
                        label="Show service charge"
                        description="Service charge line appears when the order has one."
                        checked={receipt.showServiceChargeOnReceipt}
                        onChange={(checked) =>
                          updateReceipt('showServiceChargeOnReceipt', checked)
                        }
                      />
                      <ToggleRow
                        label="Auto print"
                        description="Open the print dialog automatically when the receipt page loads. Turn off for manual printing."
                        checked={receipt.autoPrintReceipt}
                        onChange={(checked) => updateReceipt('autoPrintReceipt', checked)}
                      />
                    </div>
                  </SettingsRow>
                  </SettingsCard>

                  <aside
                    aria-label="Receipt preview"
                    className="overflow-hidden rounded-3xl border border-forest-900/[0.08] bg-cream shadow-card xl:sticky xl:top-6"
                  >
                    <div className="px-5 py-6 sm:px-6">
                      <h2 className="text-base font-bold tracking-tight text-forest-950">
                        Receipt preview
                      </h2>
                      <p className="mt-1 text-sm leading-relaxed text-forest-900/55">
                        Sample order using the choices on this page.
                      </p>
                      <div className="mt-4 space-y-3">
                        <ReceiptPreview view={data} draft={receipt} logoUrl={logoUrl} />
                        <p className="text-xs leading-relaxed text-forest-900/50">
                          This preview uses the saved restaurant details and the choices on this
                          page. Save to apply them to printed receipts.
                        </p>
                      </div>
                    </div>
                  </aside>
                </div>
              )}

              {activeSection === 'opening-hours' && (
                <SettingsCard>
                  <SettingsRow
                    title="Weekly schedule"
                    description="Set opening and closing times for each day. Add more than one shift for split service."
                    divided={false}
                  >
                    <div className="space-y-4">
                    <ToggleRow
                      label="Temporarily closed"
                      description="Show that the restaurant is closed for now. The weekly schedule is kept unchanged."
                      checked={openingHours.temporarilyClosed}
                      onChange={(checked) =>
                        setOpeningHours((previous) =>
                          previous ? { ...previous, temporarilyClosed: checked } : previous,
                        )
                      }
                    />
                    {openingHours.temporarilyClosed && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900">
                        The restaurant is marked as temporarily closed. Turn this off when you
                        reopen.
                      </div>
                    )}

                    <div className="space-y-3">
                      {WEEKDAYS.map((day) => {
                        const schedule = openingHours.days[day];
                        const dayError = errors[`hours.${day}`];
                        return (
                          <div
                            key={day}
                            className={`rounded-xl border p-4 transition ${
                              schedule.enabled
                                ? 'border-forest-900/[0.10] bg-paper/50'
                                : 'border-forest-900/[0.06] bg-cream'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <Switch
                                  checked={schedule.enabled}
                                  onChange={(checked) => toggleDay(day, checked)}
                                  label={`${DAY_LABELS[day]} open`}
                                />
                                <div>
                                  <p className="text-sm font-semibold text-forest-950">
                                    {DAY_LABELS[day]}
                                  </p>
                                  <p className="text-xs text-forest-900/50">
                                    {schedule.enabled
                                      ? `${schedule.shifts.length} ${
                                          schedule.shifts.length === 1 ? 'shift' : 'shifts'
                                        } · ${general.timezone}`
                                      : 'Closed'}
                                  </p>
                                </div>
                              </div>
                              {schedule.enabled && schedule.shifts.length < 4 && (
                                <button
                                  type="button"
                                  className="btn-secondary px-3 py-1.5 text-xs"
                                  onClick={() => addShift(day)}
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  Add shift
                                </button>
                              )}
                            </div>

                            {schedule.enabled && (
                              <div className="mt-3 space-y-2">
                                {schedule.shifts.length === 0 && (
                                  <p className="text-xs text-forest-900/50">
                                    No shifts yet. Add a shift to set opening and closing times.
                                  </p>
                                )}
                                {schedule.shifts.map((shift, index) => {
                                  const openError = errors[`hours.${day}.${index}.open`];
                                  const closeError = errors[`hours.${day}.${index}.close`];
                                  return (
                                    <div key={index}>
                                      <div className="flex flex-wrap items-center gap-2">
                                        <input
                                          type="time"
                                          aria-label={`${DAY_LABELS[day]} shift ${index + 1} opening time`}
                                          className={`input w-auto min-w-[122px] ${
                                            openError ? 'border-red-300' : ''
                                          }`}
                                          value={shift.open}
                                          onChange={(event) =>
                                            updateShift(day, index, 'open', event.target.value)
                                          }
                                        />
                                        <span className="text-xs text-forest-900/40">to</span>
                                        <input
                                          type="time"
                                          aria-label={`${DAY_LABELS[day]} shift ${index + 1} closing time`}
                                          className={`input w-auto min-w-[122px] ${
                                            closeError ? 'border-red-300' : ''
                                          }`}
                                          value={shift.close}
                                          onChange={(event) =>
                                            updateShift(day, index, 'close', event.target.value)
                                          }
                                        />
                                        <button
                                          type="button"
                                          aria-label={`Remove ${DAY_LABELS[day]} shift ${index + 1}`}
                                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-forest-900/10 bg-cream text-red-500 transition hover:border-red-200 hover:bg-red-50"
                                          onClick={() => removeShift(day, index)}
                                        >
                                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                                        </button>
                                      </div>
                                      <ErrorText message={openError ?? closeError} />
                                    </div>
                                  );
                                })}
                                <ErrorText message={dayError} />
                                <p className="pt-1 text-[11px] leading-relaxed text-forest-900/45">
                                  Times use a 24-hour clock in {general.timezone}. A closing time
                                  earlier than the opening time ends on the next day.
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    </div>
                  </SettingsRow>
                </SettingsCard>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-forest-900/[0.08] bg-cream px-5 py-4 shadow-card">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={resetActiveSection}
                  disabled={saving}
                >
                  Discard
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? <Spinner className="h-4 w-4" /> : null}
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
          </form>
        </div>
      )}
    </div>
  );
}
