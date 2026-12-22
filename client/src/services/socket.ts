import { io, type Socket } from 'socket.io-client';
import { env } from '@/config/env';
import { refreshAccessToken } from '@/services/api';

let socket: Socket | null = null;
let detachLifecycle: (() => void) | null = null;
// True only after the server emitted `server:info`, i.e. after it joined the
// restaurant and permission rooms. Before that, events can still be missed.
let realtimeReady = false;

/**
 * Resolves the Socket.IO endpoint. In development this is empty so the Vite
 * proxy handles `/socket.io`. On a cloud deployment the API often lives on a
 * different origin (for example the backend host) and the frontend host has
 * no socket proxy, so derive the socket origin from the API base URL unless
 * `VITE_SOCKET_URL` is set explicitly.
 */
function resolveSocketUrl(): string | undefined {
  if (env.VITE_SOCKET_URL) {
    return env.VITE_SOCKET_URL;
  }
  if (/^https?:\/\//i.test(env.VITE_API_BASE_URL)) {
    return new URL(env.VITE_API_BASE_URL).origin;
  }
  return undefined;
}

/** True when the shared socket is connected AND joined its server rooms. */
export function isRealtimeConnected(): boolean {
  return Boolean(socket?.connected) && realtimeReady;
}

/** Errors that mean the handshake token was rejected, not a network problem. */
function isAuthError(error: Error): boolean {
  const message = error.message.toLowerCase();
  return message === 'unauthorized' || message.includes('session');
}

/**
 * Handles reconnection recovery that Socket.IO cannot do alone:
 * - retry a dropped connection as soon as the tab becomes visible or online;
 * - refresh the expired access-token cookie and retry after an auth reject
 *   (Socket.IO does not auto-retry namespace handshake errors).
 */
function attachLifecycle(s: Socket): void {
  let authRetries = 0;
  let refreshing = false;

  const ensureConnected = () => {
    if (!s.connected) {
      s.connect();
    }
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      ensureConnected();
    }
  };

  const onConnect = () => {
    authRetries = 0;
  };

  const onConnectError = (error: Error) => {
    if (!isAuthError(error) || refreshing || authRetries >= 2) {
      return;
    }
    authRetries += 1;
    refreshing = true;
    refreshAccessToken()
      .then(() => {
        if (socket === s && !s.connected) {
          s.connect();
        }
      })
      .catch(() => {
        // The refresh failed, i.e. the session is gone. api.ts already
        // notifies the store so the guards redirect to the login screen.
      })
      .finally(() => {
        refreshing = false;
      });
  };

  s.on('connect', onConnect);
  s.on('connect_error', onConnectError);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('online', ensureConnected);
  window.addEventListener('focus', ensureConnected);

  detachLifecycle = () => {
    s.off('connect', onConnect);
    s.off('connect_error', onConnectError);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('online', ensureConnected);
    window.removeEventListener('focus', ensureConnected);
  };
}

/**
 * Lazily initializes a single Socket.IO connection.
 * Uses the Vite dev proxy (/socket.io) or the explicitly configured URL.
 */
export function connectSocket(): Socket {
  if (socket) {
    return socket;
  }
  const url = resolveSocketUrl();
  socket = io(url, {
    path: '/socket.io',
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    randomizationFactor: 0.5,
    timeout: 20000,
  });
  socket.on('disconnect', () => {
    realtimeReady = false;
  });
  socket.on('server:info', () => {
    realtimeReady = true;
  });
  attachLifecycle(socket);
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  detachLifecycle?.();
  detachLifecycle = null;
  realtimeReady = false;
  socket?.disconnect();
  socket = null;
}
