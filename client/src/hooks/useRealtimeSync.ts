import { useEffect } from 'react';
import {
  SOCKET_EVENTS,
  type InventoryUpdatedPayload,
  type KitchenCreatedPayload,
  type KitchenUpdatedPayload,
  type NotificationPayload,
  type OrderUpdatedPayload,
  type TableUpdatedPayload,
} from '@restaurant/shared';
import { connectSocket } from '@/services/socket';
import { apiSlice } from '@/store/api/apiSlice';
import { addToast } from '@/store/slices/toastSlice';
import { useAppDispatch } from '@/store/hooks';

type InvalidationTag = Parameters<typeof apiSlice.util.invalidateTags>[0][number];

/** Wait a short moment so a burst of events causes one refetch, not many. */
const INVALIDATE_BATCH_MS = 120;
const MAX_SEEN_IDS = 500;

/**
 * Bridges server Socket.IO domain events (module 8) into RTK Query tag
 * invalidations and targeted notifications. Subscribed queries (orders,
 * kitchen display, tables, customers, dashboard) refetch as soon as an event
 * arrives, keeping every open view in sync without polling.
 *
 * - Duplicate events are ignored through the server `eventId`.
 * - Invalidations are batched to avoid repeated full-list refetches when a
 *   slow network delivers several events together.
 * - Each event updates the whole tag type (for example `Orders`), so list,
 *   detail and dashboard summary all stay correct.
 * - Notification toasts come only from the server's permission-targeted
 *   rooms; the client never invents a notification from a broadcast event.
 */
export function useRealtimeSync() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    const socket = connectSocket();
    let wasDisconnected = false;

    const pendingTags = new Map<string, InvalidationTag>();
    let flushTimer: number | null = null;

    const flushInvalidations = () => {
      flushTimer = null;
      const batch = [...pendingTags.values()];
      pendingTags.clear();
      if (batch.length > 0) {
        dispatch(apiSlice.util.invalidateTags(batch));
      }
    };

    const enqueueInvalidations = (tags: readonly InvalidationTag[]) => {
      for (const tag of tags) {
        if (!tag) continue;
        const key = typeof tag === 'string' ? tag : `${tag.type}:${'id' in tag ? String(tag.id) : ''}`;
        pendingTags.set(key, tag);
      }
      if (flushTimer === null) {
        flushTimer = window.setTimeout(flushInvalidations, INVALIDATE_BATCH_MS);
      }
    };

    const processedEvents = new Set<string>();
    const processedNotifications = new Set<string>();
    const markOnce = (store: Set<string>, id: string | undefined): boolean => {
      if (!id) return true;
      if (store.has(id)) return false;
      store.add(id);
      if (store.size > MAX_SEEN_IDS) {
        const oldest = store.values().next().value;
        if (oldest) store.delete(oldest);
      }
      return true;
    };

    // Events emitted while the socket was down are lost, so refresh every
    // live view once the connection is back. A full refetch replaces the
    // cached lists, so reconnecting never duplicates orders.
    const onDisconnect = () => {
      wasDisconnected = true;
    };
    const onConnect = () => {
      if (wasDisconnected) {
        enqueueInvalidations([
          'Orders',
          'KitchenOrders',
          'Tables',
          'Customers',
          'Payments',
          'InventoryItems',
          'InventoryTransactions',
        ]);
      }
      wasDisconnected = false;
    };

    const onOrderUpdated = (payload: OrderUpdatedPayload) => {
      if (!markOnce(processedEvents, payload.eventId)) return;
      // `Orders` covers the list, open order detail and dashboard/report
      // queries. `Payments` updates the payment history and dashboard cards.
      enqueueInvalidations([
        'Orders',
        'Payments',
        ...(payload.orderId ? ([{ type: 'Orders', id: payload.orderId }] as const) : []),
      ]);
    };
    const onKitchenCreated = (payload: KitchenCreatedPayload) => {
      if (!markOnce(processedEvents, payload.eventId)) return;
      enqueueInvalidations(['KitchenOrders']);
    };
    const onKitchenUpdated = (payload: KitchenUpdatedPayload) => {
      if (!markOnce(processedEvents, payload.eventId)) return;
      enqueueInvalidations(['KitchenOrders']);
    };
    const onTableUpdated = (payload: TableUpdatedPayload) => {
      if (!markOnce(processedEvents, payload.eventId)) return;
      enqueueInvalidations([
        'Tables',
        ...(payload.tableId ? ([{ type: 'Tables', id: payload.tableId }] as const) : []),
      ]);
    };
    const onCustomerUpdated = () => {
      enqueueInvalidations(['Customers']);
    };
    // Order-level stock movements (consume/reverse) refresh the inventory
    // views and the analytics low-stock widget without polling (module 4).
    const onInventoryUpdated = (payload: InventoryUpdatedPayload) => {
      if (!markOnce(processedEvents, payload.eventId)) return;
      enqueueInvalidations(['InventoryItems', 'InventoryTransactions']);
    };
    const onNotification = (payload: NotificationPayload) => {
      if (!payload?.id || !markOnce(processedNotifications, payload.id)) return;
      dispatch(
        addToast({
          type: 'info',
          title: payload.title,
          message: payload.message,
          action: payload.actionPath
            ? { label: payload.actionLabel || 'Open', to: payload.actionPath }
            : undefined,
          durationMs: 8000,
        }),
      );
    };

    socket.on('disconnect', onDisconnect);
    socket.on('connect', onConnect);
    socket.on(SOCKET_EVENTS.orderUpdated, onOrderUpdated);
    socket.on(SOCKET_EVENTS.kitchenCreated, onKitchenCreated);
    socket.on(SOCKET_EVENTS.kitchenUpdated, onKitchenUpdated);
    socket.on(SOCKET_EVENTS.tableUpdated, onTableUpdated);
    socket.on(SOCKET_EVENTS.customerUpdated, onCustomerUpdated);
    socket.on(SOCKET_EVENTS.inventoryUpdated, onInventoryUpdated);
    socket.on(SOCKET_EVENTS.notification, onNotification);

    return () => {
      socket.off('disconnect', onDisconnect);
      socket.off('connect', onConnect);
      socket.off(SOCKET_EVENTS.orderUpdated, onOrderUpdated);
      socket.off(SOCKET_EVENTS.kitchenCreated, onKitchenCreated);
      socket.off(SOCKET_EVENTS.kitchenUpdated, onKitchenUpdated);
      socket.off(SOCKET_EVENTS.tableUpdated, onTableUpdated);
      socket.off(SOCKET_EVENTS.customerUpdated, onCustomerUpdated);
      socket.off(SOCKET_EVENTS.inventoryUpdated, onInventoryUpdated);
      socket.off(SOCKET_EVENTS.notification, onNotification);
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer);
      }
    };
  }, [dispatch]);

  return null;
}
