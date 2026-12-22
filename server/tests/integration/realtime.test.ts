import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Server as SocketServer } from 'socket.io';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  SOCKET_EVENTS,
  type NotificationPayload,
  type OrderUpdatedPayload,
} from '@restaurant/shared';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { runWithScope } from '../../src/config/tenant-context.js';
import { login } from '../../src/services/auth.service.js';
import { initSocket } from '../../src/sockets/index.js';
import { createEmployee, createTenant } from '../helpers/factories.js';

let httpServer: HttpServer;
let ioServer: SocketServer;
let baseUrl: string;
const openSockets: Socket[] = [];

interface Captured {
  events: { channel: string; payload: unknown }[];
  notifications: NotificationPayload[];
  orderEvents: OrderUpdatedPayload[];
}

function capture(socket: Socket): Captured {
  const captured: Captured = { events: [], notifications: [], orderEvents: [] };
  for (const channel of Object.values(SOCKET_EVENTS)) {
    if (channel === SOCKET_EVENTS.notification) continue;
    socket.on(channel, (payload: unknown) => {
      captured.events.push({ channel, payload });
      if (channel === SOCKET_EVENTS.orderUpdated) {
        captured.orderEvents.push(payload as OrderUpdatedPayload);
      }
    });
  }
  socket.on(SOCKET_EVENTS.notification, (payload: NotificationPayload) => {
    captured.notifications.push(payload);
  });
  return captured;
}

function connectSocket(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(baseUrl, {
      path: '/socket.io',
      transports: ['websocket'],
      auth: { token },
      reconnection: false,
      forceNew: true,
    });
    openSockets.push(socket);
    // `server:info` is sent after the server joined the restaurant/permission
    // rooms, so waiting for it makes the test deterministic.
    socket.once('server:info', () => resolve(socket));
    socket.once('connect_error', (error) => reject(error));
  });
}

async function api(
  token: string,
  path: string,
  options?: { method?: string; body?: unknown },
): Promise<{ status: number; json: { data?: Record<string, unknown>; message?: string } }> {
  const response = await fetch(`${baseUrl}/api/v1${path}`, {
    method: options?.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `access_token=${token}`,
    },
    body: options?.body ? JSON.stringify(options.body) : undefined,
  });
  return { status: response.status, json: (await response.json()) as never };
}

function wait(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function seedVenue(prefix: string) {
  const tenant = await createTenant({ name: prefix, ownerEmail: `${prefix}-owner@test.local` });
  const menuItemId = await runWithScope({ kind: 'tenant', restaurantId: tenant.restaurantId }, async () => {
    await prisma.restaurantSettings.create({
      data: { restaurantId: tenant.restaurantId, orderNumberPrefix: prefix.toUpperCase() },
    });
    const category = await prisma.menuCategory.create({
      data: { restaurantId: tenant.restaurantId, name: 'Mains' },
    });
    const item = await prisma.menuItem.create({
      data: {
        restaurantId: tenant.restaurantId,
        name: 'Burger',
        price: '10.00',
        categoryId: category.id,
      },
    });
    return item.id;
  });
  const cashier = await createEmployee(tenant.restaurantId, {
    email: `${prefix}-cashier@test.local`,
    role: 'CASHIER',
  });
  const waiter = await createEmployee(tenant.restaurantId, {
    email: `${prefix}-waiter@test.local`,
    role: 'WAITER',
  });
  const kitchen = await createEmployee(tenant.restaurantId, {
    email: `${prefix}-kitchen@test.local`,
    role: 'KITCHEN_STAFF',
  });
  return { tenant, menuItemId, cashier, waiter, kitchen };
}

async function tokenFor(email: string, password: string): Promise<string> {
  return (await login({ email, password })).accessToken;
}

beforeAll(async () => {
  httpServer = createServer(app);
  ioServer = new SocketServer(httpServer, { cors: { origin: '*' } });
  initSocket(ioServer);
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
  const address = httpServer.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  for (const socket of openSockets) {
    socket.close();
  }
  await new Promise<void>((resolve) => ioServer.close(() => resolve()));
});

describe('real-time order flow', () => {
  it('sends role-targeted notifications and events after commit, without duplicates', async () => {
    const venue = await seedVenue('rt');
    const adminToken = await tokenFor('rt-owner@test.local', 'Owner@12345');
    const cashierToken = await tokenFor('rt-cashier@test.local', 'Employee@12345');
    const waiterToken = await tokenFor('rt-waiter@test.local', 'Employee@12345');
    const kitchenToken = await tokenFor('rt-kitchen@test.local', 'Employee@12345');

    const admin = await connectSocket(adminToken);
    const cashier = await connectSocket(cashierToken);
    const waiter = await connectSocket(waiterToken);
    const kitchen = await connectSocket(kitchenToken);
    const adminView = capture(admin);
    const cashierView = capture(cashier);
    const waiterView = capture(waiter);
    const kitchenView = capture(kitchen);

    // Cashier places a new order.
    const created = await api(cashierToken, '/orders', {
      method: 'POST',
      body: {
        orderType: 'TAKEAWAY',
        items: [{ menuItemId: venue.menuItemId, quantity: 1 }],
      },
    });
    expect(created.status).toBe(201);
    const orderId = (created.json.data?.order as { id: string; orderNumber: string }).id;
    const orderNumber = (created.json.data?.order as { orderNumber: string }).orderNumber;
    await wait();

    // Sync event reaches every staff screen in the restaurant.
    for (const view of [adminView, cashierView, waiterView, kitchenView]) {
      expect(view.orderEvents.some((event) => event.orderId === orderId && event.change === 'created')).toBe(true);
    }
    // Only the owner/admin gets the new-order toast; the actor and other roles do not.
    expect(adminView.notifications).toHaveLength(1);
    expect(adminView.notifications[0]).toMatchObject({
      kind: 'ORDER_CREATED',
      orderId,
      orderNumber,
    });
    expect(adminView.notifications[0].actionPath).toBe(`/app/orders?order=${orderId}`);
    expect(cashierView.notifications).toHaveLength(0);
    expect(waiterView.notifications).toHaveLength(0);
    expect(kitchenView.notifications).toHaveLength(0);

    // Cashier confirms the order, so the kitchen ticket is created.
    const confirmed = await api(cashierToken, `/orders/${orderId}/status`, {
      method: 'POST',
      body: { status: 'CONFIRMED' },
    });
    expect(confirmed.status).toBe(200);
    await wait();

    expect(kitchenView.events.some((event) => event.channel === SOCKET_EVENTS.kitchenCreated)).toBe(true);
    expect(adminView.notifications.some((item) => item.kind === 'KITCHEN_TICKET_CREATED')).toBe(true);
    expect(kitchenView.notifications.filter((item) => item.kind === 'KITCHEN_TICKET_CREATED')).toHaveLength(1);
    expect(waiterView.notifications).toHaveLength(0);
    expect(cashierView.notifications).toHaveLength(0);

    // Find the ticket and move it to READY from the kitchen screen.
    const tickets = await api(kitchenToken, '/kitchen-orders?limit=10');
    const ticket = (tickets.json.data?.items as { id: string; orderId: string }[]).find(
      (item) => item.orderId === orderId,
    );
    expect(ticket).toBeDefined();
    for (const status of ['ACCEPTED', 'PREPARING', 'READY']) {
      const result = await api(kitchenToken, `/kitchen-orders/${ticket!.id}/status`, {
        method: 'POST',
        body: { status },
      });
      expect(result.status).toBe(200);
    }
    await wait();

    // READY needs cashier/admin action. The kitchen actor is not notified.
    expect(cashierView.notifications.filter((item) => item.kind === 'KITCHEN_READY')).toHaveLength(1);
    expect(adminView.notifications.filter((item) => item.kind === 'KITCHEN_READY')).toHaveLength(1);
    expect(kitchenView.notifications.filter((item) => item.kind === 'KITCHEN_READY')).toHaveLength(0);
    expect(waiterView.notifications).toHaveLength(0);

    // Repeating READY is a no-op: no duplicate event and no duplicate toast.
    const kitchenEventsBefore = kitchenView.events.filter(
      (event) => event.channel === SOCKET_EVENTS.kitchenUpdated,
    ).length;
    const cashierNotificationsBefore = cashierView.notifications.length;
    const repeated = await api(kitchenToken, `/kitchen-orders/${ticket!.id}/status`, {
      method: 'POST',
      body: { status: 'READY' },
    });
    expect(repeated.status).toBe(200);
    await wait();
    expect(
      kitchenView.events.filter((event) => event.channel === SOCKET_EVENTS.kitchenUpdated).length,
    ).toBe(kitchenEventsBefore);
    expect(cashierView.notifications.length).toBe(cashierNotificationsBefore);
    expect(new Set(adminView.notifications.map((item) => item.id)).size).toBe(
      adminView.notifications.length,
    );
  });

  it('keeps events and notifications inside one restaurant', async () => {
    const alpha = await seedVenue('alpha');
    const beta = await seedVenue('beta');
    const alphaAdmin = await connectSocket(await tokenFor('alpha-owner@test.local', 'Owner@12345'));
    const alphaCashier = await connectSocket(
      await tokenFor('alpha-cashier@test.local', 'Employee@12345'),
    );
    const betaAdmin = await connectSocket(await tokenFor('beta-owner@test.local', 'Owner@12345'));
    const alphaAdminView = capture(alphaAdmin);
    const alphaCashierView = capture(alphaCashier);
    const betaAdminView = capture(betaAdmin);

    // Beta creates an order. Alpha must receive nothing.
    const created = await api(await tokenFor('beta-cashier@test.local', 'Employee@12345'), '/orders', {
      method: 'POST',
      body: { orderType: 'TAKEAWAY', items: [{ menuItemId: beta.menuItemId, quantity: 1 }] },
    });
    expect(created.status).toBe(201);
    await wait();

    expect(betaAdminView.orderEvents).toHaveLength(1);
    expect(betaAdminView.notifications).toHaveLength(1);
    expect(alphaAdminView.events).toHaveLength(0);
    expect(alphaAdminView.notifications).toHaveLength(0);
    expect(alphaCashierView.events).toHaveLength(0);
    expect(alphaCashierView.notifications).toHaveLength(0);

    // Alpha creates an order. Beta must receive nothing.
    const alphaOrder = await api(await tokenFor('alpha-cashier@test.local', 'Employee@12345'), '/orders', {
      method: 'POST',
      body: { orderType: 'TAKEAWAY', items: [{ menuItemId: alpha.menuItemId, quantity: 1 }] },
    });
    expect(alphaOrder.status).toBe(201);
    await wait();

    expect(alphaAdminView.orderEvents).toHaveLength(1);
    expect(betaAdminView.orderEvents).toHaveLength(1);
    expect(betaAdminView.events.filter((event) => event.channel === SOCKET_EVENTS.orderUpdated)).toHaveLength(1);
  });
});
