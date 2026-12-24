import type {
  AddOrderItemsInput,
  CreateOrderInput,
  CreateOrderItemInput,
  ListOrdersQuery,
  OrderItemProfile,
  OrderProfile,
  Paginated,
  UpdateOrderInput,
  UpdateOrderStatusInput,
} from '@restaurant/shared';
import { OrderStatus, Prisma, type Order, type RestaurantSettings } from '@prisma/client';
import { prisma, TRANSACTION_OPTIONS } from '../config/prisma.js';
import { requireTenantId } from '../config/tenant-context.js';
import { ApiError } from '../utils/ApiError.js';
import { fromCents, percentOf, taxIncludedIn, toCents } from '../utils/money.js';
import { derivePaymentStatus } from '../utils/billing.js';
import { realtime } from '../sockets/realtime.js';
import {
  assertStockAvailable,
  consumeIngredients,
  reverseConsumption,
  reverseIngredients,
} from './inventory-consumption.service.js';

const ALLOW_ITEM_EDITS: OrderStatus[] = [OrderStatus.PENDING, OrderStatus.CONFIRMED];

const STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  [OrderStatus.CONFIRMED]: [OrderStatus.PREPARING, OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY],
  [OrderStatus.READY]: [OrderStatus.SERVED],
  [OrderStatus.SERVED]: [OrderStatus.COMPLETED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: [],
};

const orderInclude = (): Prisma.OrderInclude => ({
  items: { orderBy: { createdAt: 'asc' } },
  table: { select: { tableNumber: true, name: true } },
  customer: { select: { name: true } },
  user: { select: { name: true } },
});

type OrderWithRelations = Prisma.OrderGetPayload<{ include: ReturnType<typeof orderInclude> }>;

/**
 * Serializes item mutations against the order-confirm/cancel transaction.
 * Confirmation locks the order row through its own UPDATE; add/remove items
 * must take the same lock before deciding how to adjust stock, so a line never
 * slips through between a pending confirm and a confirmed cancel.
 */
async function lockOrderStatus(tx: Prisma.TransactionClient, orderId: string): Promise<OrderStatus | null> {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
  const row = await tx.order.findUnique({ where: { id: orderId }, select: { status: true } });
  return row?.status ?? null;
}

interface AddOnSnapshot {
  name: string;
  price: string;
}

function toItem(item: OrderWithRelations['items'][number]): OrderItemProfile {
  return {
    id: item.id,
    orderId: item.orderId,
    menuItemId: item.menuItemId,
    name: item.name,
    variationName: item.variationName,
    addOns: item.addOns as AddOnSnapshot[] | null,
    quantity: item.quantity,
    unitPrice: item.unitPrice.toString(),
    lineTotal: item.lineTotal.toString(),
    discountAmount: item.discountAmount.toString(),
    taxAmount: item.taxAmount.toString(),
    notes: item.notes,
    createdAt: item.createdAt.toISOString(),
  };
}

function toOrder(order: OrderWithRelations): OrderProfile {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    orderType: order.orderType,
    status: order.status,
    paymentStatus: order.paymentStatus,
    customerId: order.customerId,
    customerName: order.customer?.name ?? null,
    tableId: order.tableId,
    tableNumber: order.table?.tableNumber ?? null,
    tableName: order.table?.name ?? null,
    userId: order.userId,
    userName: order.user.name,
    subtotal: order.subtotal.toString(),
    itemDiscountTotal: order.itemDiscountTotal.toString(),
    discountAmount: order.discountAmount.toString(),
    taxAmount: order.taxAmount.toString(),
    serviceChargeAmount: order.serviceChargeAmount.toString(),
    grandTotal: order.grandTotal.toString(),
    totalPaid: order.totalPaid.toString(),
    balanceDue: order.balanceDue.toString(),
    notes: order.notes,
    kitchenNotes: order.kitchenNotes,
    cancelledReason: order.cancelledReason,
    completedAt: order.completedAt?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map(toItem),
  };
}

function orderTypeText(type: Order['orderType']): string {
  if (type === 'DINE_IN') return 'Dine-in';
  if (type === 'TAKEAWAY') return 'Takeaway';
  return 'Delivery';
}

function seatText(order: {
  table?: { tableNumber: number } | null;
  customer?: { name: string } | null;
}): string {
  if (order.table) {
    return `Table ${String(order.table.tableNumber).padStart(2, '0')}`;
  }
  return order.customer?.name ?? 'Walk-in';
}

async function requireOrder(id: string): Promise<OrderWithRelations> {
  const order = await prisma.order.findUnique({ where: { id }, include: orderInclude() });
  if (!order) {
    throw ApiError.notFound('Order not found');
  }
  return order;
}

async function getSettings() {
  const settings = await prisma.restaurantSettings.findFirst();
  if (!settings) {
    throw new ApiError(500, 'Restaurant settings are not configured');
  }
  return settings;
}

/** Whether the restaurant currently accepts new orders of this type. */
function isOrderTypeEnabled(settings: RestaurantSettings, type: Order['orderType']): boolean {
  if (type === 'DINE_IN') return settings.orderTypeDineIn;
  if (type === 'TAKEAWAY') return settings.orderTypeTakeaway;
  return settings.orderTypeDelivery;
}

/** Whether the service charge applies to this order type under saved settings. */
function serviceChargeApplies(settings: RestaurantSettings, type: Order['orderType']): boolean {
  if (!settings.serviceChargeEnabled) return false;
  if (type === 'DINE_IN') return settings.serviceChargeDineIn;
  if (type === 'TAKEAWAY') return settings.serviceChargeTakeaway;
  return settings.serviceChargeDelivery;
}

async function nextOrderNumber(prefix: string, fallbackStart: number): Promise<string> {
  const last = await prisma.order.findFirst({
    where: { orderNumber: { startsWith: prefix } },
    orderBy: { createdAt: 'desc' },
    select: { orderNumber: true },
  });
  let sequence = fallbackStart;
  if (last) {
    const trailing = Number(last.orderNumber.slice(prefix.length));
    if (Number.isFinite(trailing)) {
      sequence = Math.max(sequence, trailing + 1);
    }
  }
  return `${prefix}${String(sequence).padStart(6, '0')}`;
}

// ---- Item resolution & pricing -------------------------------

interface ResolvedLine {
  menuItemId: string;
  name: string;
  variationName: string | null;
  addOns: AddOnSnapshot[];
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  taxRate: string;
  taxAmountCents: number;
  notes: string | null;
}

async function resolveLines(
  inputs: CreateOrderItemInput[],
  settings: RestaurantSettings,
): Promise<ResolvedLine[]> {
  const ids = [...new Set(inputs.map((item) => item.menuItemId))];
  const menuItems = await prisma.menuItem.findMany({
    where: { id: { in: ids } },
    include: { variations: true, addOns: true },
  });
  const byId = new Map(menuItems.map((item) => [item.id, item]));

  return inputs.map((input) => {
    const menuItem = byId.get(input.menuItemId);
    if (!menuItem) {
      throw ApiError.notFound(`Menu item not found: ${input.menuItemId}`);
    }
    if (menuItem.status !== 'ACTIVE' || !menuItem.available) {
      throw ApiError.conflict(`${menuItem.name} is not available for ordering.`);
    }

    let variationName: string | null = null;
    let unitPriceCents = toCents(menuItem.price.toString());
    if (input.variationId) {
      const variation = menuItem.variations.find((candidate) => candidate.id === input.variationId);
      if (!variation) {
        throw ApiError.badRequest('The selected variation does not belong to this item.');
      }
      variationName = variation.name;
      unitPriceCents += toCents(variation.priceAdjustment.toString());
    }

    const addOns: AddOnSnapshot[] = [];
    for (const addOnId of input.addOnIds ?? []) {
      const addOn = menuItem.addOns.find((candidate) => candidate.id === addOnId);
      if (!addOn) {
        throw ApiError.badRequest('A selected add-on does not belong to this item.');
      }
      if (!addOn.available) {
        throw ApiError.conflict(`The add-on "${addOn.name}" is not available.`);
      }
      addOns.push({ name: addOn.name, price: fromCents(toCents(addOn.price.toString())) });
    }

    const quantity = input.quantity ?? 1;
    const perUnitCents = unitPriceCents + addOns.reduce((sum, addOn) => sum + toCents(addOn.price), 0);
    const lineTotalCents = perUnitCents * quantity;
    // A menu item's own rate wins. Items without one use the restaurant's
    // default tax percentage. A disabled tax switch always records zero tax.
    const itemRate = Number.parseFloat(menuItem.taxRate.toString());
    const effectiveRate =
      itemRate > 0 ? menuItem.taxRate.toString() : settings.taxPercentage.toString();
    let taxAmountCents = 0;
    if (settings.taxEnabled) {
      taxAmountCents = settings.taxInclusive
        ? taxIncludedIn(lineTotalCents, effectiveRate)
        : percentOf(lineTotalCents, effectiveRate);
    }

    return {
      menuItemId: menuItem.id,
      name: menuItem.name,
      variationName,
      addOns,
      quantity,
      unitPriceCents,
      lineTotalCents,
      taxRate: effectiveRate,
      taxAmountCents,
      notes: input.notes ?? null,
    };
  });
}

function buildTotals(
  lines: ResolvedLine[],
  existingLines: { lineTotal: { toString(): string }; taxAmount: { toString(): string } }[],
) {
  let subtotalCents = 0;
  let taxCents = 0;
  for (const line of existingLines) {
    subtotalCents += toCents(line.lineTotal.toString());
    taxCents += toCents(line.taxAmount.toString());
  }
  for (const line of lines) {
    subtotalCents += line.lineTotalCents;
    taxCents += line.taxAmountCents;
  }
  return { subtotalCents, taxCents };
}

function orderTotals(
  subtotalCents: number,
  taxCents: number,
  orderLevelDiscount: string | undefined,
  settings: RestaurantSettings,
  orderType: Order['orderType'],
) {
  const discountCents = orderLevelDiscount ? toCents(orderLevelDiscount) : 0;
  const serviceChargeCents = serviceChargeApplies(settings, orderType)
    ? percentOf(subtotalCents, settings.serviceChargePct.toString())
    : 0;
  // Inclusive prices already contain tax, so the recorded tax portion is not
  // added on top of the subtotal.
  const taxableAddOn = settings.taxEnabled && !settings.taxInclusive ? taxCents : 0;
  const grandTotalCents = subtotalCents - discountCents + taxableAddOn + serviceChargeCents;
  return {
    discountCents,
    serviceChargeCents,
    grandTotalCents: Math.max(0, grandTotalCents),
  };
}

// ---- Create --------------------------------------------------

export async function createOrder(
  userId: string,
  input: CreateOrderInput,
): Promise<OrderProfile> {
  const settings = await getSettings();
  const orderType = input.orderType ?? settings.defaultOrderType;
  if (!isOrderTypeEnabled(settings, orderType)) {
    throw ApiError.badRequest(`${orderTypeText(orderType)} orders are disabled in restaurant settings.`);
  }
  if (input.tableId && orderType !== 'DINE_IN') {
    throw ApiError.badRequest('A table can only be assigned to a DINE_IN order.');
  }
  if (input.tableId) {
    const table = await prisma.restaurantTable.findUnique({ where: { id: input.tableId } });
    if (!table) {
      throw ApiError.notFound('Table not found');
    }
  }
  if (input.customerId) {
    const customer = await prisma.customer.findUnique({ where: { id: input.customerId } });
    if (!customer) {
      throw ApiError.notFound('Customer not found');
    }
  }

  const lines = await resolveLines(input.items, settings);
  // `lines` already carries the menuItemId and quantity the stock math needs,
  // so the same shape feeds both the totals and the availability gate.
  const consumptionLines = lines.map((line) => ({
    menuItemId: line.menuItemId,
    quantity: line.quantity,
  }));
  const { subtotalCents, taxCents } = buildTotals(lines, []);

  const requestedDiscountCents = input.discountAmount ? toCents(input.discountAmount) : 0;
  if (requestedDiscountCents > 0) {
    if (!settings.discountEnabled) {
      throw ApiError.badRequest('Order discounts are disabled in restaurant settings.');
    }
    if (settings.maxDiscountPercent !== null) {
      const maxDiscountCents = percentOf(subtotalCents, settings.maxDiscountPercent.toString());
      if (requestedDiscountCents > maxDiscountCents) {
        throw ApiError.badRequest(
          `Discount cannot be more than ${settings.maxDiscountPercent.toString()}% of the subtotal.`,
        );
      }
    }
  }
  const { discountCents, serviceChargeCents, grandTotalCents } = orderTotals(
    subtotalCents,
    taxCents,
    input.discountAmount,
    settings,
    orderType,
  );

  let attempt = 0;
  while (attempt < 3) {
    attempt += 1;
    const orderNumber = await nextOrderNumber(settings.orderNumberPrefix, settings.orderNumberStart);
    try {
      const order = await prisma.$transaction(async (tx) => {
        // Fail fast if the cart cannot be satisfied by current stock, before any
        // write happens. Runs inside the transaction so the check and the order
        // see one consistent view; the authoritative atomic deduction still
        // happens later, in consumeIngredients, when the order is confirmed.
        await assertStockAvailable(tx, consumptionLines, 'Insufficient stock for this order.');

        const created = await tx.order.create({
          data: {
            restaurantId: requireTenantId(),
            orderNumber,
            orderType,
            status: OrderStatus.PENDING,
            userId,
            tableId: input.tableId ?? null,
            customerId: input.customerId ?? null,
            notes: input.notes ?? null,
            kitchenNotes: input.kitchenNotes ?? null,
            subtotal: fromCents(subtotalCents),
            itemDiscountTotal: '0',
            discountAmount: fromCents(discountCents),
            taxAmount: fromCents(taxCents),
            serviceChargeAmount: fromCents(serviceChargeCents),
            grandTotal: fromCents(grandTotalCents),
            totalPaid: '0',
            balanceDue: fromCents(grandTotalCents),
            items: {
              create: lines.map((line) => ({
                restaurantId: requireTenantId(),
                menuItemId: line.menuItemId,
                name: line.name,
                variationName: line.variationName,
                addOns: line.addOns.length ? (line.addOns as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
                quantity: line.quantity,
                unitPrice: fromCents(line.unitPriceCents),
                lineTotal: fromCents(line.lineTotalCents),
                discountAmount: '0',
                taxAmount: fromCents(line.taxAmountCents),
                notes: line.notes,
              })),
            },
          },
          include: orderInclude(),
        });
        if (created.tableId) {
          await tx.restaurantTable.update({
            where: { id: created.tableId },
            data: { status: 'OCCUPIED' },
          });
        }
        return created;
      }, TRANSACTION_OPTIONS);
      realtime.orderUpdated({
        orderId: order.id,
        change: 'created',
        orderNumber: order.orderNumber,
        status: order.status,
        tableId: order.tableId,
        orderType: order.orderType,
        paymentStatus: order.paymentStatus,
      });
      if (order.tableId) {
        realtime.tableUpdated({ tableId: order.tableId });
      }
      // Cashiers, managers and owners act on new orders. Other roles stay
      // quiet; waiters and kitchen staff have no action for a pending order.
      realtime.notify({
        payload: {
          kind: 'ORDER_CREATED',
          title: `New order ${order.orderNumber}`,
          message: `${orderTypeText(order.orderType)} · ${seatText(order)}`,
          orderId: order.id,
          orderNumber: order.orderNumber,
          actionLabel: 'Open order',
          actionPath: `/app/orders?order=${order.id}`,
        },
        permissions: ['PAYMENTS_CREATE'],
        excludeUserId: userId,
      });
      return toOrder(order);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        continue;
      }
      throw error;
    }
  }
  throw ApiError.conflict('Could not allocate an order number. Please try again.');
}

// ---- Read ----------------------------------------------------

export async function listOrders(params: ListOrdersQuery): Promise<Paginated<OrderProfile>> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 20;

  const where: Prisma.OrderWhereInput = {};
  if (params.status) where.status = params.status;
  if (params.paymentStatus) where.paymentStatus = params.paymentStatus;
  if (params.orderType) where.orderType = params.orderType;
  if (params.search) {
    where.OR = [
      { orderNumber: { contains: params.search, mode: 'insensitive' } },
      { table: { tableNumber: { equals: parseInt(params.search, 10) || -1 } } },
      { customer: { name: { contains: params.search, mode: 'insensitive' } } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: orderInclude(),
    }),
  ]);

  return {
    items: rows.map((order) => ({ ...toOrder(order), items: [] })),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

export async function getOrder(id: string): Promise<OrderProfile> {
  return toOrder(await requireOrder(id));
}

// ---- Update --------------------------------------------------

export async function updateOrder(id: string, input: UpdateOrderInput): Promise<OrderProfile> {
  await requireOrder(id);
  if (input.tableId && input.orderType && input.orderType !== 'DINE_IN') {
    throw ApiError.badRequest('A table can only be assigned to a DINE_IN order.');
  }
  if (input.orderType) {
    const settings = await getSettings();
    if (!isOrderTypeEnabled(settings, input.orderType)) {
      throw ApiError.badRequest(
        `${orderTypeText(input.orderType)} orders are disabled in restaurant settings.`,
      );
    }
  }
  const order = await prisma.order.update({
    where: { id },
    data: {
      notes: input.notes ?? undefined,
      kitchenNotes: input.kitchenNotes ?? undefined,
      customerId: input.customerId ?? undefined,
      tableId: input.tableId ?? undefined,
      orderType: input.orderType,
    },
    include: orderInclude(),
  });
  realtime.orderUpdated({
    orderId: id,
    change: 'updated',
    orderNumber: order.orderNumber,
    status: order.status,
    tableId: order.tableId,
    orderType: order.orderType,
    paymentStatus: order.paymentStatus,
  });
  return toOrder(order);
}

// ---- Items ---------------------------------------------------

async function recalcTotals(orderId: string) {
  const existing = await prisma.orderItem.findMany({
    where: { orderId },
    select: { lineTotal: true, taxAmount: true },
  });
  const { subtotalCents, taxCents } = buildTotals([], existing);
  const settings = await getSettings();
  const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const storedDiscount = order.discountAmount.toString();
  const discount = storedDiscount === '0' || storedDiscount === '0.00' ? undefined : storedDiscount;
  const totals = orderTotals(subtotalCents, taxCents, discount, settings, order.orderType);
  const paidCents = toCents(order.totalPaid.toString());
  const refundCount = await prisma.payment.count({ where: { orderId, isRefund: true } });
  return prisma.order.update({
    where: { id: orderId },
    data: {
      subtotal: fromCents(subtotalCents),
      taxAmount: fromCents(taxCents),
      serviceChargeAmount: fromCents(totals.serviceChargeCents),
      grandTotal: fromCents(totals.grandTotalCents),
      balanceDue: fromCents(Math.max(0, totals.grandTotalCents - paidCents)),
      paymentStatus: derivePaymentStatus({
        netPaidCents: paidCents,
        grandTotalCents: totals.grandTotalCents,
        hasRefunds: refundCount > 0,
      }),
    },
    include: orderInclude(),
  });
}

export async function addItems(
  id: string,
  input: AddOrderItemsInput,
  userId: string,
): Promise<OrderProfile> {
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) throw ApiError.notFound('Order not found');
  if (!ALLOW_ITEM_EDITS.includes(order.status)) {
    throw ApiError.conflict('Items can only be added while the order is PENDING or CONFIRMED.');
  }
  const settings = await getSettings();
  const lines = await resolveLines(input.items, settings);
  let kitchenTicketId: string | undefined;
  let effectiveStatus: OrderStatus = order.status;
  let stockTouched = false;
  await prisma.$transaction(async (tx) => {
    const lock = await lockOrderStatus(tx, id);
    if (!lock) throw ApiError.notFound('Order not found');
    effectiveStatus = lock;
    if (!ALLOW_ITEM_EDITS.includes(lock)) {
      throw ApiError.conflict('Items can only be added while the order is PENDING or CONFIRMED.');
    }
    const orderItems: { id: string }[] = [];
    for (const line of lines) {
      const createdItem = await tx.orderItem.create({
        data: {
          restaurantId: requireTenantId(),
          orderId: id,
          menuItemId: line.menuItemId,
          name: line.name,
          variationName: line.variationName,
          addOns: line.addOns.length ? (line.addOns as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
          quantity: line.quantity,
          unitPrice: fromCents(line.unitPriceCents),
          lineTotal: fromCents(line.lineTotalCents),
          discountAmount: '0',
          taxAmount: fromCents(line.taxAmountCents),
          notes: line.notes,
        },
      });
      orderItems.push(createdItem);
    }
    // Items added to a confirmed order reach the kitchen: append to the open
    // ticket if one exists, otherwise mint a fresh ticket (module 7).
    if (effectiveStatus === 'CONFIRMED') {
      const openTicket = await tx.kitchenOrder.findFirst({
        where: { orderId: id, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
        orderBy: { createdAt: 'asc' },
      });
      if (openTicket) {
        await tx.kitchenOrderItem.createMany({
          data: lines.map((line, index) => ({
            restaurantId: requireTenantId(),
            kitchenOrderId: openTicket.id,
            orderItemId: orderItems[index].id,
            menuItemId: line.menuItemId,
            name: line.name,
            quantity: line.quantity,
            notes: line.notes,
            variant: line.variationName,
          })),
        });
        kitchenTicketId = openTicket.id;
      } else {
        const previousTickets = await tx.kitchenOrder.count({ where: { orderId: id } });
        const ticket = await tx.kitchenOrder.create({
          data: {
            restaurantId: requireTenantId(),
            orderId: id,
            notes: order.kitchenNotes,
            ticketNumber: previousTickets + 1,
            items: {
              create: lines.map((line, index) => ({
                restaurantId: requireTenantId(),
                orderItemId: orderItems[index].id,
                menuItemId: line.menuItemId,
                name: line.name,
                quantity: line.quantity,
                notes: line.notes,
                variant: line.variationName,
              })),
            },
          },
        });
        kitchenTicketId = ticket.id;
      }
      // New items on a confirmed order also consume their ingredients (module 4).
      stockTouched = await consumeIngredients(tx, {
        orderId: id,
        userId,
        lines: lines.map((line) => ({ menuItemId: line.menuItemId, quantity: line.quantity })),
        note: `Consumed by ${order.orderNumber}`,
      });
    }
  }, TRANSACTION_OPTIONS);
  realtime.orderUpdated({
    orderId: id,
    change: 'updated',
    orderNumber: order.orderNumber,
    status: effectiveStatus,
    tableId: order.tableId,
    orderType: order.orderType,
  });
  if (effectiveStatus === 'CONFIRMED' && kitchenTicketId) {
    realtime.kitchenUpdated({ kitchenOrderId: kitchenTicketId, orderId: id, orderNumber: order.orderNumber });
  }
  if (stockTouched) {
    realtime.inventoryUpdated({ orderId: id });
  }
  return toOrder(await recalcTotals(id));
}

export async function removeItem(
  orderId: string,
  itemId: string,
  userId: string,
): Promise<OrderProfile> {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw ApiError.notFound('Order not found');
  if (!ALLOW_ITEM_EDITS.includes(order.status)) {
    throw ApiError.conflict('Items can only be removed while the order is PENDING or CONFIRMED.');
  }
  const item = await prisma.orderItem.findFirst({ where: { id: itemId, orderId } });
  if (!item) throw ApiError.notFound('Order item not found');
  let effectiveStatus: OrderStatus = order.status;
  let stockTouched = false;
  await prisma.$transaction(async (tx) => {
    const lock = await lockOrderStatus(tx, orderId);
    if (!lock) throw ApiError.notFound('Order not found');
    effectiveStatus = lock;
    if (!ALLOW_ITEM_EDITS.includes(lock)) {
      throw ApiError.conflict('Items can only be removed while the order is PENDING or CONFIRMED.');
    }
    await tx.orderItem.delete({ where: { id: itemId } });
    // Removing a line from a confirmed order releases the stock it consumed
    // (module 4). The ORDER_CANCEL rows keep the ledger's netting exact.
    if (effectiveStatus === 'CONFIRMED') {
      stockTouched = await reverseIngredients(tx, {
        orderId,
        userId,
        lines: [{ menuItemId: item.menuItemId, quantity: item.quantity }],
        note: `Removed from ${order.orderNumber}`,
      });
    }
  }, TRANSACTION_OPTIONS);
  realtime.orderUpdated({
    orderId,
    change: 'updated',
    orderNumber: order.orderNumber,
    status: effectiveStatus,
    tableId: order.tableId,
    orderType: order.orderType,
  });
  if (effectiveStatus === 'CONFIRMED') {
    realtime.kitchenUpdated({ orderId, orderNumber: order.orderNumber });
  }
  if (stockTouched) {
    realtime.inventoryUpdated({ orderId });
  }
  return toOrder(await recalcTotals(orderId));
}

// ---- Status --------------------------------------------------

export async function updateStatus(
  id: string,
  input: UpdateOrderStatusInput,
  userId: string,
): Promise<OrderProfile> {
  const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
  if (!order) throw ApiError.notFound('Order not found');

  if (input.status === order.status) {
    return toOrder(await requireOrder(id));
  }
  const allowed = STATUS_TRANSITIONS[order.status];
  if (!allowed.includes(input.status)) {
    throw ApiError.conflict(`Cannot move an order from ${order.status} to ${input.status}.`);
  }
  if (input.status === 'CANCELLED' && !input.cancelledReason) {
    throw ApiError.badRequest('A reason is required to cancel an order.');
  }

  let ticketCreated = false;
  let ticketCreatedId: string | undefined;
  let stockTouched = false;
  const updated = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const next = await tx.order.update({
      where: { id },
      data: {
        status: input.status,
        cancelledReason: input.status === 'CANCELLED' ? input.cancelledReason ?? null : order.cancelledReason,
        completedAt: input.status === 'COMPLETED' ? now : order.completedAt,
      },
      include: orderInclude(),
    });

    // Confirming an order releases the kitchen ticket (module 7).
    if (input.status === 'CONFIRMED') {
      const existingTickets = await tx.kitchenOrder.count({ where: { orderId: id } });
      if (existingTickets === 0) {
        const ticket = await tx.kitchenOrder.create({
          data: {
            restaurantId: requireTenantId(),
            orderId: id,
            notes: order.kitchenNotes,
            items: {
              create: order.items.map((item) => ({
                restaurantId: requireTenantId(),
                orderItemId: item.id,
                menuItemId: item.menuItemId,
                name: item.name,
                quantity: item.quantity,
                notes: item.notes,
                variant: item.variationName,
              })),
            },
          },
        });
        ticketCreated = true;
        ticketCreatedId = ticket.id;
      }
    }

    // Consuming stock the moment production starts (module 3). Runs inside
    // the same transaction as the status change, so an out-of-stock error
    // rolls the order back to PENDING without a ticket or ledger rows. The
    // order-row update above serializes concurrent confirms; the SALE check
    // keeps a second confirm from deducting twice.
    //
    // This must also cover PENDING -> COMPLETED, which is a legal transition
    // for orders that never enter the kitchen flow. Gating this on CONFIRMED
    // alone let those orders complete with no stock deducted and no ledger.
    if (input.status === 'CONFIRMED' || input.status === 'COMPLETED') {
      const alreadyConsumed = await tx.inventoryTransaction.count({
        where: { referenceIds: id, type: 'SALE' },
      });
      if (alreadyConsumed === 0) {
        stockTouched = await consumeIngredients(tx, {
          orderId: id,
          userId,
          lines: order.items.map((item) => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
          })),
          note: `Consumed by ${order.orderNumber}`,
        });
      }
    }

    if (input.status === 'COMPLETED' && next.tableId) {
      await tx.restaurantTable.update({
        where: { id: next.tableId },
        data: { status: 'CLEANING' },
      });
      if (next.customerId) {
        const customer = await tx.customer.findUnique({ where: { id: next.customerId } });
        if (customer) {
          await tx.customer.update({
            where: { id: customer.id },
            data: {
              totalOrders: customer.totalOrders + 1,
              totalSpending: fromCents(
                toCents(customer.totalSpending.toString()) + toCents(next.grandTotal.toString()),
              ),
            },
          });
        }
      }
    }

    if (input.status === 'CANCELLED' && next.tableId) {
      const openOrders = await tx.order.count({
        where: { tableId: next.tableId, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
      });
      if (openOrders === 0) {
        await tx.restaurantTable.update({
          where: { id: next.tableId },
          data: { status: 'AVAILABLE' },
        });
      }
    }

    // Cancelling an order releases any stock it still consumes (module 4).
    // PENDING orders never consumed anything, so this is a no-op for them; the
    // ledger netting is idempotent even under a concurrent double-cancel.
    if (input.status === 'CANCELLED') {
      stockTouched = await reverseConsumption(tx, {
        orderId: id,
        userId,
        note: `Reversal for cancelled ${order.orderNumber}`,
      });
    }

    return next;
  }, TRANSACTION_OPTIONS);

  if (input.status === 'CONFIRMED' && ticketCreated) {
    realtime.kitchenCreated({ orderId: id, kitchenOrderId: ticketCreatedId, orderNumber: updated.orderNumber });
    // The kitchen staff and KDS operators act on this ticket. Front-of-house
    // does not need a second toast for a confirmation it just performed.
    realtime.notify({
      payload: {
        kind: 'KITCHEN_TICKET_CREATED',
        title: `New kitchen ticket · ${updated.orderNumber}`,
        message: `${orderTypeText(updated.orderType)} · ${seatText(updated)}`,
        orderId: id,
        orderNumber: updated.orderNumber,
        kitchenOrderId: ticketCreatedId,
        actionLabel: 'Open KDS',
        actionPath: '/app/kds',
      },
      permissions: ['KITCHEN_READ'],
      excludeUserId: userId,
    });
  }
  realtime.orderUpdated({
    orderId: id,
    change: 'status',
    orderNumber: updated.orderNumber,
    status: updated.status,
    tableId: updated.tableId,
    orderType: updated.orderType,
    paymentStatus: updated.paymentStatus,
  });
  if (stockTouched) {
    realtime.inventoryUpdated({ orderId: id });
  }
  if (input.status === 'COMPLETED' || input.status === 'CANCELLED') {
    realtime.tableUpdated(updated.tableId ? { tableId: updated.tableId } : {});
    realtime.customerUpdated(updated.customerId ? { customerId: updated.customerId } : {});
  }

  return toOrder(updated);
}