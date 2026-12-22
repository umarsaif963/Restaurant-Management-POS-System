import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { Server } from 'socket.io';
import type { Permission } from '@prisma/client';
import {
  SOCKET_EVENTS,
  type CustomerUpdatedPayload,
  type InventoryUpdatedPayload,
  type KitchenCreatedPayload,
  type KitchenUpdatedPayload,
  type NotificationPayload,
  type OrderUpdatedPayload,
  type TableUpdatedPayload,
} from '@restaurant/shared';
import { currentTenantId } from '../config/tenant-context.js';

/**
 * In-process domain event bus (module 8).
 *
 * Services publish after committed mutations; the socket layer bridges the
 * bus to the connected clients. Keeping the bus separate from Socket.IO
 * means services don't need a reference to `io` and nothing is emitted when
 * a transaction rolls back.
 *
 * Every event carries the restaurant it happened in. The socket layer only
 * forwards it to the clients of that restaurant, so one venue's tickets and
 * orders never appear on another venue's screen.
 */
const bus = new EventEmitter();

interface BusEvent {
  payload: unknown;
  restaurantId: string | null;
}

interface NotificationBusEvent {
  payload: NotificationPayload;
  restaurantId: string | null;
  permissions: Permission[];
  excludeUserId?: string;
}

function publish(channel: string, payload: unknown): void {
  const stamped =
    typeof payload === 'object' && payload !== null
      ? { ...(payload as Record<string, unknown>), eventId: randomUUID() }
      : payload;
  const event: BusEvent = { payload: stamped, restaurantId: currentTenantId() };
  bus.emit(channel, event);
}

/**
 * The room a client of the given restaurant listens on.
 */
export function restaurantRoom(restaurantId: string): string {
  return `restaurant:${restaurantId}`;
}

/** Room for every connected member of one job role inside a restaurant. */
export function roleRoom(restaurantId: string, role: string): string {
  return `restaurant:${restaurantId}:role:${role}`;
}

/**
 * Room for every connected member of a restaurant that holds a permission.
 * Works for custom roles and per-account grants as well as built-in roles.
 */
export function permissionRoom(restaurantId: string, permission: string): string {
  return `restaurant:${restaurantId}:perm:${permission}`;
}

/** Room for all open connections of one user, used to skip the actor. */
export function userRoom(userId: string): string {
  return `user:${userId}`;
}

/** Forwards every known channel to the clients of the restaurant it happened in. */
export function bridgeToSocket(io: Server): void {
  for (const channel of Object.values(SOCKET_EVENTS)) {
    if (channel === SOCKET_EVENTS.notification) {
      continue;
    }
    bus.on(channel, (event: BusEvent) => {
      if (event.restaurantId) {
        io.to(restaurantRoom(event.restaurantId)).emit(channel, event.payload);
        return;
      }
      // Events raised outside a restaurant (platform maintenance) go to
      // everyone; they never carry tenant data.
      io.emit(channel, event.payload);
    });
  }

  // Notifications are sent only to the permission rooms of the target staff.
  // Socket.IO de-duplicates a broadcast across overlapping rooms, so a user
  // with several target permissions receives the notification once.
  bus.on(SOCKET_EVENTS.notification, (event: NotificationBusEvent) => {
    if (!event.restaurantId || event.permissions.length === 0) {
      return;
    }
    const rooms = event.permissions.map((permission) =>
      permissionRoom(event.restaurantId as string, permission),
    );
    const broadcast = io.to(rooms);
    const target = event.excludeUserId
      ? broadcast.except(userRoom(event.excludeUserId))
      : broadcast;
    target.emit(SOCKET_EVENTS.notification, event.payload);
  });
}

export interface NotifyInput {
  payload: Omit<NotificationPayload, 'id' | 'createdAt'>;
  permissions: Permission[];
  excludeUserId?: string;
}

export const realtime = {
  orderUpdated(payload: OrderUpdatedPayload): void {
    publish(SOCKET_EVENTS.orderUpdated, payload);
  },
  kitchenCreated(payload: KitchenCreatedPayload): void {
    publish(SOCKET_EVENTS.kitchenCreated, payload);
  },
  kitchenUpdated(payload: KitchenUpdatedPayload): void {
    publish(SOCKET_EVENTS.kitchenUpdated, payload);
  },
  tableUpdated(payload: TableUpdatedPayload = {}): void {
    publish(SOCKET_EVENTS.tableUpdated, payload);
  },
  customerUpdated(payload: CustomerUpdatedPayload = {}): void {
    publish(SOCKET_EVENTS.customerUpdated, payload);
  },
  inventoryUpdated(payload: InventoryUpdatedPayload = {}): void {
    publish(SOCKET_EVENTS.inventoryUpdated, payload);
  },
  /**
   * Sends a toast-style notification only to staff of the current restaurant
   * who hold at least one of the target permissions. The user who caused the
   * event is skipped so their own action does not notify them twice.
   */
  notify(input: NotifyInput): void {
    const restaurantId = currentTenantId();
    if (!restaurantId || input.permissions.length === 0) {
      return;
    }
    const event: NotificationBusEvent = {
      restaurantId,
      permissions: input.permissions,
      excludeUserId: input.excludeUserId,
      payload: {
        ...input.payload,
        id: randomUUID(),
        createdAt: new Date().toISOString(),
      },
    };
    bus.emit(SOCKET_EVENTS.notification, event);
  },
};
