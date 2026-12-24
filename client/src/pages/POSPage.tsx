import { useEffect, useMemo, useRef, useState } from 'react';
import { CookingPot, Minus, Plus, Trash2, X } from 'lucide-react';
import type {
  CreateOrderInput,
  MenuItemProfile,
  OrderAddOnSnapshot,
  OrderType,
  RestaurantSettingsProfile,
  RestaurantTableProfile,
} from '@restaurant/shared';
import { Skeleton } from '@/components/ui/Skeleton';
import { ItemPickModal, type PickedLine } from '@/components/orders/ItemPickModal';
import { useListTablesQuery } from '@/store/api/tableApi';
import { useListCustomersQuery } from '@/store/api/customerApi';
import { useCreateOrderMutation } from '@/store/api/orderApi';
import { useGetSettingsQuery } from '@/store/api/settingsApi';
import { useListCategoriesQuery, useListItemsQuery } from '@/store/api/menuApi';
import { useDebounce } from '@/hooks/useDebounce';
import { useToast } from '@/hooks/useToast';
import { ORDER_TYPE_LABELS } from '@/constants/order';
import { useCurrency } from '@/hooks/useCurrency';
import { fromCents, percentOf, taxIncludedIn, toCents } from '@/utils/money';
import {
  describeCartLimit,
  evaluateCartAvailability,
  type CartAvailability,
} from '@/utils/cartAvailability';

interface CartAddOn extends OrderAddOnSnapshot {
  id: string;
}

interface CartLine {
  key: string;
  menuItemId: string;
  name: string;
  basePrice: string;
  variationId?: string;
  variationName?: string | null;
  priceAdjustment: string;
  addOns: CartAddOn[];
  notes?: string;
  taxRate: string;
  quantity: number;
}

const ORDER_TYPES: OrderType[] = ['DINE_IN', 'TAKEAWAY', 'DELIVERY'];
const CATEGORY_PAGE_SIZE = 60;

function isOrderTypeEnabled(settings: RestaurantSettingsProfile, type: OrderType): boolean {
  if (type === 'DINE_IN') return settings.orderTypeDineIn;
  if (type === 'TAKEAWAY') return settings.orderTypeTakeaway;
  return settings.orderTypeDelivery;
}

function serviceChargeApplies(settings: RestaurantSettingsProfile | undefined, type: OrderType): boolean {
  if (!settings || !settings.serviceChargeEnabled) return false;
  if (type === 'DINE_IN') return settings.serviceChargeDineIn;
  if (type === 'TAKEAWAY') return settings.serviceChargeTakeaway;
  return settings.serviceChargeDelivery;
}
/** Hard ceiling on a single cart line, independent of recipe stock. */
const MAX_LINE_QUANTITY = 99;

const DARK_INPUT =
  'h-[46px] w-full rounded-xl border border-white/10 bg-white/[0.06] px-4 text-[12px] leading-5 text-white outline-none transition placeholder:text-white/40 hover:border-white/20 focus:border-clay-400 focus:bg-white/[0.08] focus:ring-2 focus:ring-clay-400/25';

export function POSPage() {
  const toast = useToast();
  const { formatMoney } = useCurrency();

  const { data: settings } = useGetSettingsQuery();
  const { data: tables } = useListTablesQuery();
  const { data: categories } = useListCategoriesQuery();
  const { data: customers } = useListCustomersQuery({ limit: 50 });
  const [createOrder, { isLoading: placing }] = useCreateOrderMutation();

  const [orderType, setOrderType] = useState<OrderType>('DINE_IN');
  const orderTypeInitialized = useRef(false);
  const [tableId, setTableId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerQuery, setCustomerQuery] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [picking, setPicking] = useState<MenuItemProfile | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const customerFieldRef = useRef<HTMLDivElement>(null);
  const [dropdownRect, setDropdownRect] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  } | null>(null);

  const debouncedSearch = useDebounce(search, 250);

  const { data: items, isFetching } = useListItemsQuery({
    limit: CATEGORY_PAGE_SIZE,
    categoryId: categoryId || undefined,
    search: debouncedSearch || undefined,
    status: 'ACTIVE' as const,
  });

  const customerSearch = useDebounce(customerQuery, 250);
  const matches = useMemo(() => {
    const pool = customers?.items ?? [];
    if (!customerSearch.trim()) return pool.slice(0, 8);
    const needle = customerSearch.trim().toLowerCase();
    return pool
      .filter(
        (customer) =>
          customer.name.toLowerCase().includes(needle) ||
          (customer.phone ?? '').toLowerCase().includes(needle),
      )
      .slice(0, 8);
  }, [customers?.items, customerSearch]);

  const selectedTable = tables?.find((table) => table.id === tableId);
  const selectedCustomer = customers?.items.find((customer) => customer.id === customerId);

  const enabledOrderTypes = useMemo<OrderType[]>(() => {
    const saved = settings?.settings;
    if (!saved) return ORDER_TYPES;
    const list = ORDER_TYPES.filter((type) => isOrderTypeEnabled(saved, type));
    return list.length > 0 ? list : ORDER_TYPES;
  }, [settings]);

  // Start with the restaurant's default order type. If an order type is turned
  // off in settings while the POS is open, fall back to the first enabled one.
  useEffect(() => {
    const saved = settings?.settings;
    if (!saved) return;
    const list = ORDER_TYPES.filter((type) => isOrderTypeEnabled(saved, type));
    if (list.length === 0) return;
    if (!orderTypeInitialized.current) {
      orderTypeInitialized.current = true;
      setOrderType(list.includes(saved.defaultOrderType) ? saved.defaultOrderType : list[0]);
      return;
    }
    if (!list.includes(orderType)) setOrderType(list[0]);
  }, [settings, orderType]);

  // Menu items already carry their recipe-derived stock ceiling from the
  // server, so availability needs no extra request. Only the cart's own claims
  // have to be subtracted, and that is pure arithmetic over cached data.
  const itemsById = useMemo(
    () => new Map((items?.items ?? []).map((item) => [item.id, item])),
    [items?.items],
  );

  const availabilityByMenuItemId = useMemo(() => {
    const map = new Map<string, CartAvailability>();
    for (const item of items?.items ?? []) {
      map.set(item.id, evaluateCartAvailability(item, cart, itemsById));
    }
    return map;
  }, [items?.items, cart, itemsById]);

  const cartCountByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      map.set(line.menuItemId, (map.get(line.menuItemId) ?? 0) + line.quantity);
    }
    return map;
  }, [cart]);

  const uncapped: CartAvailability = { remaining: null, limitedBy: null, usage: new Map() };
  const availabilityFor = (menuItemId: string): CartAvailability =>
    availabilityByMenuItemId.get(menuItemId) ?? uncapped;

  const selectTable = (table: RestaurantTableProfile) => {
    setTableId((current) => (current === table.id ? null : table.id));
  };

  function addLine(picked: PickedLine) {
    const item = items?.items.find((candidate) => candidate.id === picked.menuItemId);
    if (!item) return;
    const variation = item.variations.find((candidate) => candidate.id === picked.variationId);
    const addOnIds = [...new Set(picked.addOnIds)];
    const addOns: CartAddOn[] = [];
    for (const id of addOnIds) {
      const addOn = item.addOns.find((candidate) => candidate.id === id);
      if (addOn) addOns.push({ id: addOn.id, name: addOn.name, price: addOn.price });
    }
    const notesValue = picked.notes?.trim() || '';

    // Existing lines of the same configuration already hold part of the stock,
    // so the ceiling is measured against everything else in the cart.
    const existing = cart.find(
      (line) =>
        line.menuItemId === item.id &&
        line.variationId === picked.variationId &&
        line.addOns
          .map((addOn) => addOn.id)
          .sort()
          .join(',') === [...addOnIds].sort().join(',') &&
        (line.notes ?? '') === notesValue,
    );
    const others = existing ? cart.filter((line) => line.key !== existing.key) : cart;
    const { remaining, limitedBy } = evaluateCartAvailability(item, others, itemsById);

    let quantity = picked.quantity;
    if (remaining !== null && quantity > remaining) {
      if (remaining <= 0) {
        toast.error(
          'Not enough stock',
          limitedBy
            ? `Only ${parseFloat(limitedBy.available)} ${limitedBy.name} left, which is not enough for another ${item.name}.`
            : `There is not enough stock for another ${item.name}.`,
        );
        setPicking(null);
        return;
      }
      toast.error(
        'Quantity reduced',
        `Only ${remaining} more ${item.name} can be made${limitedBy ? `, limited by ${limitedBy.name}` : ''
        }.`,
      );
      quantity = remaining;
    }

    const key = [
      item.id,
      picked.variationId ?? '',
      addOns
        .map((addOn) => addOn.id)
        .sort()
        .join(','),
      notesValue,
    ].join('::');

    setCart((current) => {
      const currentLine = current.find((line) => line.key === key);
      if (currentLine) {
        return current.map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + quantity } : line,
        );
      }
      return [
        ...current,
        {
          key,
          menuItemId: item.id,
          name: item.name,
          basePrice: item.price,
          variationId: picked.variationId,
          variationName: variation?.name ?? null,
          priceAdjustment: variation?.priceAdjustment ?? '0',
          addOns,
          notes: notesValue || undefined,
          taxRate: item.taxRate,
          quantity,
        },
      ];
    });
    setPicking(null);
  }

  const changeQuantity = (key: string, delta: number) => {
    setCart((current) => {
      const line = current.find((candidate) => candidate.key === key);
      if (!line) return current;

      if (delta > 0) {
        const item = itemsById.get(line.menuItemId);
        // The line's own units are excluded, otherwise the cap would shrink as
        // the quantity grows and the user could never get past the first unit.
        const others = current.filter((candidate) => candidate.key !== key);
        const { remaining } = item
          ? evaluateCartAvailability(item, others, itemsById)
          : { remaining: null };
        if (remaining !== null && line.quantity + delta > remaining) {
          return current;
        }
      }

      return current
        .map((candidate) =>
          candidate.key === key
            ? {
              ...candidate,
              quantity: Math.min(MAX_LINE_QUANTITY, Math.max(1, candidate.quantity + delta)),
            }
            : candidate,
        )
        .filter((candidate) => candidate.quantity >= 1);
    });
  };

  const removeLine = (key: string) => {
    setCart((current) => current.filter((line) => line.key !== key));
  };

  const clearCustomer = () => {
    setCustomerId(null);
    setCustomerQuery('');
    setPhone('');
    setAddress('');
  };

  const handlePhoneChange = (value: string) => {
    setPhone(value);
    const needle = value.replace(/\D/g, '');
    if (needle.length < 7) return;
    const match = (customers?.items ?? []).find(
      (customer) => (customer.phone ?? '').replace(/\D/g, '') === needle,
    );
    if (!match) return;
    setCustomerId(match.id);
    setCustomerQuery(match.name);
    setAddress((current) => (current.trim() ? current : (match.address ?? '')));
  };

  const pricing = settings?.settings;

  const totals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    const taxEnabled = pricing?.taxEnabled !== false;
    for (const line of cart) {
      const unit =
        toCents(line.basePrice) +
        toCents(line.priceAdjustment) +
        line.addOns.reduce((sum, addOn) => sum + toCents(addOn.price), 0);
      const lineTotal = unit * line.quantity;
      subtotal += lineTotal;
      if (taxEnabled) {
        const itemRate = parseFloat(line.taxRate);
        const rate = itemRate > 0 ? line.taxRate : (pricing?.taxPercentage ?? '0');
        tax += pricing?.taxInclusive
          ? taxIncludedIn(lineTotal, rate)
          : percentOf(lineTotal, rate);
      }
    }
    const serviceChargePct = serviceChargeApplies(pricing, orderType)
      ? (pricing?.serviceChargePct ?? '0')
      : '0';
    const service = percentOf(subtotal, serviceChargePct);
    const total =
      subtotal + (taxEnabled && !pricing?.taxInclusive ? tax : 0) + service;
    return { subtotal, tax, service, total };
  }, [cart, orderType, pricing]);

  const taxLabel = useMemo(() => {
    let label = 'Tax';
    if (cart.length > 0) {
      const first = cart[0].taxRate;
      if (cart.every((line) => line.taxRate === first)) {
        const effective = parseFloat(first) > 0 ? first : (pricing?.taxPercentage ?? '0');
        const numeric = parseFloat(effective);
        if (Number.isFinite(numeric)) label = `Tax (${numeric}%)`;
      }
    } else if (pricing && parseFloat(pricing.taxPercentage) > 0) {
      label = `Tax (${parseFloat(pricing.taxPercentage)}%)`;
    }
    return pricing?.taxInclusive ? label.replace('Tax', 'Tax (included)') : label;
  }, [cart, pricing]);

  /**
   * Phones cannot show the menu and the running order side by side, so the
   * order lives in a full-height sheet driven by the fixed summary bar below.
   * From `lg` up that sheet is never used and the two-column layout takes over.
   */
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);

  const hasTable = orderType !== 'DINE_IN' || tableId !== null;
  const canPlace = cart.length > 0 && hasTable && !placing;

  async function placeOrder() {
    if (!canPlace) {
      if (orderType === 'DINE_IN' && tableId === null) {
        toast.error('Select a table', 'Dine-in orders must be attached to a table.');
      }
      return;
    }
    const payload: CreateOrderInput = {
      orderType,
      tableId: orderType === 'DINE_IN' ? tableId : null,
      customerId,
      notes: notes.trim() || null,
      kitchenNotes: null,
      items: cart.map((line) => ({
        menuItemId: line.menuItemId,
        quantity: line.quantity,
        variationId: line.variationId,
        addOnIds: line.addOns.map((addOn) => addOn.id),
        notes: line.notes,
      })),
    };
    try {
      const created = await createOrder(payload).unwrap();
      toast.success(
        'Order placed',
        `${created.orderNumber} is now ${created.status.toLowerCase()}.`,
      );
      setCart([]);
      setNotes('');
      setTableId(null);
      clearCustomer();
      setCartOpen(false);
    } catch (error) {
      toast.error(
        'Could not place order',
        error instanceof Error ? error.message : 'Please try again.',
      );
    }
  }

  const serviceChargePct = serviceChargeApplies(pricing, orderType)
    ? (pricing?.serviceChargePct ?? '0')
    : '0';

  const showCustomerMatches =
    !selectedCustomer && customerQuery.trim() !== '' && matches.length > 0;

  // The customer suggestions use fixed positioning so they are not clipped
  // when the top controls scroll on short screens.
  useEffect(() => {
    if (!showCustomerMatches) {
      setDropdownRect(null);
      return;
    }
    const update = () => {
      const rect = customerFieldRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < 200 && rect.top > 220) {
        setDropdownRect({
          bottom: window.innerHeight - rect.top + 8,
          left: rect.left,
          width: rect.width,
        });
      } else {
        setDropdownRect({
          top: rect.bottom + 8,
          left: rect.left,
          width: rect.width,
        });
      }
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [showCustomerMatches]);

  return (
    <div className="-mx-4 -my-5 flex min-h-0 flex-col md:-mx-6 md:-my-6 lg:-mx-8 lg:h-[calc(100vh-4rem)] lg:flex-row lg:overflow-hidden">
      {/* Warm menu catalog */}
      <section
        aria-label="Menu"
        className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-paper px-5 pb-24 pt-5 sm:px-7 sm:pt-6 lg:h-full lg:px-8 lg:pb-8 lg:pt-7"
      >
        <input
          type="search"
          className="h-12 w-full rounded-2xl border border-forest-900/10 bg-cream px-4 text-[13px] leading-5 text-forest-950 shadow-[0_1px_2px_rgba(31,58,48,0.04)] outline-none transition placeholder:text-slate-400 hover:border-forest-900/20 focus:border-clay-400 focus:ring-2 focus:ring-clay-400/20"
          placeholder="Search menu"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search menu items"
        />

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            className={[
              'shrink-0 rounded-xl border px-3 py-2 text-xs leading-[19px] font-semibold transition',
              categoryId === ''
                ? 'border-clay-600 bg-clay-600 text-white shadow-sm'
                : 'border-forest-900/10 bg-cream text-forest-900 hover:border-clay-300 hover:text-clay-700',
            ].join(' ')}
            onClick={() => setCategoryId('')}
          >
            All
          </button>
          {(categories ?? []).map((category) => (
            <button
              key={category.id}
              type="button"
              className={[
                'shrink-0 rounded-xl border px-3 py-2 text-xs leading-[19px] font-semibold transition',
                categoryId === category.id
                  ? 'border-clay-600 bg-clay-600 text-white shadow-sm'
                  : 'border-forest-900/10 bg-cream text-forest-900 hover:border-clay-300 hover:text-clay-700',
              ].join(' ')}
              onClick={() => setCategoryId(category.id)}
            >
              {category.name}
            </button>
          ))}
        </div>

        <div className="mt-5">
          {isFetching && cart.length === 0 && picking === null ? (
            <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4 xl:gap-3">
              {Array.from({ length: 12 }).map((_, index) => (
                <Skeleton key={index} className="h-[100px] rounded-2xl sm:h-[108px]" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4 xl:gap-3">
              {(items?.items ?? []).map((item) => {
                const hasVariations = item.variations.length > 0;
                const hasOptions = hasVariations || item.addOns.length > 0;
                if (!item.available) {
                  return (
                    <div
                      key={item.id}
                      className="flex min-h-[100px] flex-col rounded-2xl border border-forest-900/10 bg-cream/50 p-3 text-left sm:min-h-[108px] sm:p-3.5 xl:px-3"
                    >
                      <p className="text-sm font-bold leading-snug tracking-tight text-slate-400 md:text-[15px]">
                        {item.name}
                      </p>
                      <p className="mt-auto pt-4 text-[11px] leading-4 font-semibold uppercase tracking-wide text-slate-400">
                        Unavailable
                      </p>
                    </div>
                  );
                }
                const stock = availabilityFor(item.id);
                const soldOut = stock.remaining === 0;
                const inCartCount = cartCountByItem.get(item.id) ?? 0;
                const inCart = inCartCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={stock.limitedBy ? `Limited by ${stock.limitedBy.name}` : undefined}
                    className={[
                      'flex min-h-[100px] flex-col rounded-2xl border bg-cream p-3 text-left transition active:scale-[0.99] sm:min-h-[108px] sm:p-3.5 xl:px-3',
                      soldOut
                        ? 'border-forest-900/10 bg-cream/60'
                        : inCart
                          ? 'border-clay-500 shadow-[0_2px_10px_-4px_rgba(198,93,45,0.35)]'
                          : 'border-forest-900/10 shadow-[0_1px_2px_rgba(31,58,48,0.05)] hover:-translate-y-0.5 hover:border-clay-300 hover:shadow-lifted',
                    ].join(' ')}
                    onClick={() =>
                      hasOptions
                        ? setPicking(item)
                        : addLine({ menuItemId: item.id, quantity: 1, addOnIds: [] })
                    }
                  >
                    <p
                      className={`text-sm font-bold leading-snug tracking-tight md:text-[15px] ${soldOut ? 'text-slate-400' : 'text-forest-950'
                        }`}
                    >
                      {item.name}
                    </p>
                    <div className="mt-auto flex items-end justify-between gap-1.5 pt-4 sm:gap-2">
                      {soldOut ? (
                        <span className="text-[11px] leading-4 font-semibold uppercase tracking-wide text-red-600">
                          Out of stock
                        </span>
                      ) : (
                        <span className="text-xs font-bold leading-5 text-clay-600 sm:text-[13px]">
                          {hasVariations ? 'Choose size' : formatMoney(item.price)}
                        </span>
                      )}
                      {!soldOut && inCart ? (
                        <span className="shrink-0 text-[11px] leading-4 font-bold text-forest-600">
                          × {inCartCount}
                        </span>
                      ) : !soldOut && stock.remaining !== null ? (
                        <span className="shrink-0 text-[11px] leading-4 font-bold text-clay-700 sm:text-xs">
                          {stock.remaining} left
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {!isFetching && (items?.items.length ?? 0) === 0 && (
            <p className="py-10 text-center text-[13px] leading-5 text-slate-400">No menu items match.</p>
          )}
        </div>
      </section>

      {/* Dark current order panel */}
      <aside
        className={[
          'theme-panel flex min-h-0 flex-col overflow-hidden bg-forest-900 text-white',
          cartOpen ? 'fixed inset-0 z-40' : 'hidden lg:flex',
          'lg:static lg:z-auto lg:flex lg:h-full lg:w-[34%] lg:min-w-[330px] lg:max-w-[460px] lg:shrink-0',
        ].join(' ')}
        role={cartOpen ? 'dialog' : undefined}
        aria-modal={cartOpen ? true : undefined}
        aria-label="Current order"
      >
        <div className="min-h-0 shrink overflow-y-auto overflow-x-hidden px-6 pt-6 scrollbar-forest lg:px-7 lg:pt-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[20px] font-bold leading-7 tracking-tight text-white">Current order</h2>
            {cartOpen && (
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="-mr-2 rounded-lg p-2 text-white/60 transition hover:bg-white/10 hover:text-white lg:hidden"
                aria-label="Close current order"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          <div
            className={`mt-5 grid gap-2.5 ${enabledOrderTypes.length === 1 ? 'grid-cols-1' : enabledOrderTypes.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}
            role="group"
            aria-label="Order type"
          >
            {enabledOrderTypes.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={orderType === type}
                className={[
                  'rounded-xl border px-2 py-3 text-[12px] leading-5 font-bold tracking-tight transition',
                  orderType === type
                    ? 'border-clay-600 bg-clay-600 text-white shadow-sm shadow-forest-950/30'
                    : 'border-white/10 bg-white/[0.04] text-white/90 hover:border-white/20 hover:bg-white/[0.08]',
                ].join(' ')}
                onClick={() => {
                  setOrderType(type);
                  if (type !== 'DELIVERY') clearCustomer();
                }}
              >
                {ORDER_TYPE_LABELS[type]}
              </button>
            ))}
          </div>

          <div className={orderType === 'TAKEAWAY' ? 'hidden' : 'mt-5 space-y-3'}>
            {orderType === 'DELIVERY' && (
            <div ref={customerFieldRef} className="relative">
              <input
                type="search"
                className={`${DARK_INPUT} ${selectedCustomer ? 'pr-20' : ''}`}
                placeholder="Search customers"
                value={selectedCustomer ? selectedCustomer.name : customerQuery}
                onChange={(event) => {
                  setCustomerQuery(event.target.value);
                  setCustomerId(null);
                }}
                aria-label="Search customers"
              />
              {selectedCustomer && (
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1.5 text-[10px] leading-4 font-semibold text-clay-200 transition hover:bg-white/10 hover:text-white"
                  onClick={clearCustomer}
                >
                  Clear
                </button>
              )}
              {showCustomerMatches && dropdownRect && (
                <ul
                  className="theme-panel fixed z-50 max-h-56 overflow-y-auto overflow-x-hidden rounded-xl border border-white/10 bg-forest-800 p-1 shadow-pop scrollbar-forest"
                  style={{
                    top: dropdownRect.top,
                    bottom: dropdownRect.bottom,
                    left: dropdownRect.left,
                    width: dropdownRect.width,
                  }}
                >
                  {matches.map((customer) => (
                    <li key={customer.id}>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-[12px] leading-5 text-white/90 transition hover:bg-white/10 hover:text-white"
                        onClick={() => {
                          setCustomerId(customer.id);
                          setCustomerQuery(customer.name);
                          setPhone((current) =>
                            current.trim() ? current : (customer.phone ?? ''),
                          );
                          setAddress((current) =>
                            current.trim() ? current : (customer.address ?? ''),
                          );
                        }}
                      >
                        <span className="truncate">{customer.name}</span>
                        {customer.phone && (
                          <span className="shrink-0 text-[10px] leading-4 text-white/45">{customer.phone}</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            )}

            {orderType === 'DELIVERY' && (
              <input
                type="tel"
                inputMode="tel"
                className={DARK_INPUT}
                placeholder="Phone number"
                value={phone}
                onChange={(event) => handlePhoneChange(event.target.value)}
                aria-label="Phone number"
              />
            )}

            {orderType === 'DELIVERY' && (
              <input
                type="text"
                className={DARK_INPUT}
                placeholder="Delivery address"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                maxLength={250}
                aria-label="Delivery address"
              />
            )}

            {orderType === 'DINE_IN' && (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2 text-[9.5px] leading-4 font-semibold uppercase tracking-[0.12em] text-white/45">
                  <span>Select table</span>
                  {selectedTable && (
                    <span className="normal-case tracking-normal text-clay-200">
                      Table {String(selectedTable.tableNumber).padStart(2, '0')}
                      {selectedTable.name ? ` · ${selectedTable.name}` : ''}
                    </span>
                  )}
                </div>
                {tables?.length ? (
                  <div className="grid max-h-[9.5rem] grid-cols-6 gap-2 overflow-y-auto pr-1 scrollbar-forest sm:grid-cols-8">
                    {tables.map((table) => {
                      const busy = table.status === 'OCCUPIED';
                      const active = table.id === tableId;
                      return (
                        <button
                          key={table.id}
                          type="button"
                          disabled={busy}
                          className={[
                            'flex h-11 flex-col items-center justify-center rounded-xl border px-2 text-[10px] font-semibold leading-none transition',
                            active
                              ? 'border-clay-600 bg-clay-600 text-white shadow-sm'
                              : busy
                                ? 'cursor-not-allowed border-white/5 bg-white/[0.03] text-white/25'
                                : 'border-white/10 bg-white/[0.05] text-white/80 hover:border-clay-400 hover:bg-white/10',
                          ].join(' ')}
                          onClick={() => selectTable(table)}
                          title={
                            busy ? `${table.tableNumber} is in use` : `Table ${table.tableNumber}`
                          }
                        >
                          <span>{String(table.tableNumber).padStart(2, '0')}</span>
                          {busy && <span className="mt-0.5 text-[8px] font-medium opacity-80">In use</span>}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[12px] leading-5 text-white/45">No tables configured yet.</p>
                )}
              </div>
            )}
          </div>
        </div>

        <div
          className={`min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-6 scrollbar-forest lg:px-7 ${
            cart.length > 0 ? 'min-h-[72px]' : 'min-h-0'
          }`}
        >
          <div className="flex min-h-full min-w-0 flex-col">
          {cart.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
              <CookingPot className="h-8 w-8 text-white/20" />
              <p className="text-[12px] leading-5 text-white/40">Tap menu items to build the order.</p>
            </div>
          ) : (
            <ul className="mt-4">
              {cart.map((line) => {
                const unit =
                  toCents(line.basePrice) +
                  toCents(line.priceAdjustment) +
                  line.addOns.reduce((sum, addOn) => sum + toCents(addOn.price), 0);
                const lineTotal = unit * line.quantity;
                // Judge the ceiling without this line's own claim on stock.
                const lineAvailability = (() => {
                  const item = itemsById.get(line.menuItemId);
                  if (!item) return uncapped;
                  return evaluateCartAvailability(
                    item,
                    cart.filter((candidate) => candidate.key !== line.key),
                    itemsById,
                  );
                })();
                const atStockLimit = lineAvailability.remaining === 0;
                const atMax = line.quantity >= MAX_LINE_QUANTITY;
                const increaseDisabled = atStockLimit || atMax;
                const limitMessage = describeCartLimit(lineAvailability);
                return (
                  <li key={line.key} className="border-b border-white/10 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold leading-5 tracking-tight text-white">
                          {line.name}
                        </p>
                        {line.variationName && (
                          <p className="mt-0.5 break-words text-[10.5px] leading-4 text-white/50">
                            {line.variationName}
                          </p>
                        )}
                        {line.addOns.length > 0 && (
                          <p className="mt-0.5 break-words text-[10.5px] leading-4 text-white/50">
                            {line.addOns
                              .map((addOn) => `${addOn.name} +${formatMoney(addOn.price)}`)
                              .join(', ')}
                          </p>
                        )}
                        {line.notes && (
                          <p className="mt-0.5 break-words text-[10.5px] leading-4 italic text-white/40">
                            “{line.notes}”
                          </p>
                        )}
                        <p className="mt-1 text-[10.5px] leading-4 text-white/60">
                          {formatMoney(fromCents(lineTotal))}
                        </p>
                        {limitMessage && (
                          <p className="mt-1 break-words text-[10.5px] leading-4 font-medium text-clay-200">
                            {limitMessage}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white transition hover:border-white/25 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                          disabled={line.quantity <= 1}
                          onClick={() => changeQuantity(line.key, -1)}
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="min-w-7 text-center text-[12px] leading-5 font-bold text-white">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white transition hover:border-white/25 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                          disabled={increaseDisabled}
                          onClick={() => changeQuantity(line.key, 1)}
                          aria-label="Increase quantity"
                          title={
                            atStockLimit
                              ? (limitMessage ?? 'No more stock available')
                              : atMax
                                ? `Maximum ${MAX_LINE_QUANTITY} per line`
                                : undefined
                          }
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          className="ml-0.5 rounded-lg p-1.5 text-white/30 transition hover:bg-white/10 hover:text-red-300"
                          onClick={() => removeLine(line.key)}
                          aria-label={`Remove ${line.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {cart.length > 0 && (
            <div className="mt-auto pt-3">
              <input
                type="text"
                className={DARK_INPUT}
                placeholder="Order notes (optional)"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={500}
                aria-label="Order notes"
              />
            </div>
          )}
          </div>
        </div>

        <div className="shrink-0 px-6 pb-6 pt-4 lg:px-7 lg:pb-7">
          <div className="space-y-2 text-[12px] leading-5">
            <div className="flex justify-between text-white/60">
              <span>Subtotal</span>
              <span className="font-medium text-white/85">
                {formatMoney(fromCents(totals.subtotal))}
              </span>
            </div>
            {pricing?.taxEnabled !== false && (
              <div className="flex justify-between text-white/60">
                <span>{taxLabel}</span>
                <span className="font-medium text-white/85">
                  {formatMoney(fromCents(totals.tax))}
                </span>
              </div>
            )}
            {Number(serviceChargePct) > 0 && (
              <div className="flex justify-between text-white/60">
                <span>Service charge ({serviceChargePct}%)</span>
                <span className="font-medium text-white/85">
                  {formatMoney(fromCents(totals.service))}
                </span>
              </div>
            )}
            <div className="!mt-3 flex items-center justify-between gap-3 border-t border-dashed border-white/15 pt-3.5">
              <span className="text-[14px] leading-6 font-semibold text-white">Total</span>
              <span className="text-[22px] font-bold leading-none tracking-tight text-clay-300">
                {formatMoney(fromCents(totals.total))}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="mt-4 flex h-14 w-full items-center justify-center rounded-xl bg-clay-400 text-[14px] leading-6 font-bold tracking-tight text-forest-950 transition hover:bg-clay-300 focus:outline-none focus:ring-2 focus:ring-clay-200 focus:ring-offset-2 focus:ring-offset-forest-900 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!canPlace}
            onClick={placeOrder}
          >
            {placing ? 'Placing order…' : 'Place order'}
          </button>
        </div>
      </aside>

      {/*
        Phones only: a fixed bar keeps the running total reachable while the
        cashier is still browsing the menu. `env(safe-area-inset-bottom)` keeps
        it clear of the iOS home indicator.
      */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-forest-900/10 bg-cream/95 px-4 pt-3 shadow-[0_-8px_24px_-14px_rgba(31,58,48,0.3)] backdrop-blur lg:hidden"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      >
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <span className="flex flex-col">
            <span className="text-[13px] font-semibold leading-5 text-forest-900">
              {cartCount} {cartCount === 1 ? 'item' : 'items'}
            </span>
            <span className="text-[11px] leading-4 text-forest-900/55">View current order</span>
          </span>
          <span className="text-[15px] font-bold leading-6 text-clay-700">
            {formatMoney(fromCents(totals.total))}
          </span>
        </button>
      </div>

      <ItemPickModal
        item={picking}
        maxQuantity={picking ? availabilityFor(picking.id).remaining : null}
        onClose={() => setPicking(null)}
        onAdd={addLine}
      />
    </div>
  );
}
