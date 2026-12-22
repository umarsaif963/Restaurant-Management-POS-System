import type { Socket } from 'socket.io-client';
import { connectSocket } from './socket';

export type RealtimeState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface ServerInfoEvent {
  service: string;
  timestamp: string;
}

export interface RealtimeSnapshot {
  state: RealtimeState;
  serverInfo: ServerInfoEvent | null;
}

/**
 * Shared realtime status store. Every component that shows the connection
 * indicator reads the same snapshot, derived only from real Socket.IO events
 * (never forced by tab visibility). The socket is a module singleton, so all
 * subscribers share one connection.
 */
let snapshot: RealtimeSnapshot = { state: 'connecting', serverInfo: null };
const listeners = new Set<() => void>();
let boundSocket: Socket | null = null;
let unbind: (() => void) | null = null;

function update(next: Partial<RealtimeSnapshot>): void {
  const state = next.state ?? snapshot.state;
  const serverInfo = next.serverInfo !== undefined ? next.serverInfo : snapshot.serverInfo;
  if (state === snapshot.state && serverInfo === snapshot.serverInfo) {
    return;
  }
  snapshot = { state, serverInfo };
  listeners.forEach((listener) => listener());
}

function isAuthError(error: Error): boolean {
  const message = error.message.toLowerCase();
  return message === 'unauthorized' || message.includes('session');
}

/** Manager state during a throttled reconnect timer is "closed". */
function isReconnectPending(socket: Socket): boolean {
  const manager = socket.io as unknown as { _readyState?: string };
  return manager._readyState === 'closed';
}

function bind(socket: Socket): void {
  if (boundSocket === socket) {
    return;
  }
  unbind?.();
  boundSocket = socket;

  // Reflect the real state right away: the socket may have connected (or
  // dropped) before this component mounted, so no new event would arrive.
  if (socket.connected) {
    update({ state: 'connected' });
  } else if (socket.active && isReconnectPending(socket)) {
    update({ state: 'reconnecting' });
  } else if (socket.active) {
    update({ state: 'connecting' });
  } else {
    update({ state: 'disconnected' });
  }

  const onConnect = () => update({ state: 'connected' });
  const onDisconnect = () =>
    update({ state: socket.active ? 'reconnecting' : 'disconnected' });
  const onConnectError = (error: Error) => {
    if (isAuthError(error)) {
      update({ state: 'error' });
      return;
    }
    update({ state: socket.active && isReconnectPending(socket) ? 'reconnecting' : 'error' });
  };
  const onServerInfo = (info: ServerInfoEvent) => update({ serverInfo: info });
  const onReconnectAttempt = () => update({ state: 'reconnecting' });
  const onReconnectFailed = () => update({ state: 'disconnected' });

  socket.on('connect', onConnect);
  socket.on('disconnect', onDisconnect);
  socket.on('connect_error', onConnectError);
  socket.on('server:info', onServerInfo);
  socket.io.on('reconnect_attempt', onReconnectAttempt);
  socket.io.on('reconnect_failed', onReconnectFailed);

  unbind = () => {
    socket.off('connect', onConnect);
    socket.off('disconnect', onDisconnect);
    socket.off('connect_error', onConnectError);
    socket.off('server:info', onServerInfo);
    socket.io.off('reconnect_attempt', onReconnectAttempt);
    socket.io.off('reconnect_failed', onReconnectFailed);
    boundSocket = null;
  };
}

export function subscribeRealtime(listener: () => void): () => void {
  listeners.add(listener);
  bind(connectSocket());
  return () => {
    listeners.delete(listener);
  };
}

export function getRealtimeSnapshot(): RealtimeSnapshot {
  return snapshot;
}
