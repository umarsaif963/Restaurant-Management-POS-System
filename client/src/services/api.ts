import axios, { type InternalAxiosRequestConfig } from 'axios';
import type { ApiResponse } from '@restaurant/shared';
import { env } from '@/config/env';

/**
 * The API namespace is mounted at `/api` on the server, while every endpoint in
 * `store/api/*` is declared as `/v1/...`. Axios joins `baseURL` and the
 * endpoint path, so the `/api` segment has to be present exactly once in the
 * base URL. Normalising here keeps that decision in a single place and makes it
 * idempotent, so `VITE_API_BASE_URL` may be given either as the bare origin or
 * with the `/api` suffix already applied.
 */
function resolveApiBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
}

/**
 * Shared Axios instance used by the RTK Query base query and any direct calls.
 * `withCredentials` sends the HTTP-only auth cookies (module 3).
 */
export const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(env.VITE_API_BASE_URL),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const AUTH_PATHS = /\/auth\/(login|refresh|logout|forgot-password|reset-password)/;

function isAuthPath(url?: string): boolean {
  return !!url && AUTH_PATHS.test(url);
}

/**
 * Registered callbacks invoked when a refresh attempt fails, i.e. the session
 * is genuinely dead. The store uses this to clear the cached user.
 */
const sessionExpiredCallbacks = new Set<() => void>();

export function onSessionExpired(callback: () => void): () => void {
  sessionExpiredCallbacks.add(callback);
  return () => {
    sessionExpiredCallbacks.delete(callback);
  };
}

function notifySessionExpired(): void {
  sessionExpiredCallbacks.forEach((callback) => callback());
}

let refreshPromise: Promise<unknown> | null = null;

function attemptRefresh(): Promise<unknown> {
  if (!refreshPromise) {
    refreshPromise = apiClient
      .post('/v1/auth/refresh')
      .catch((error) => {
        notifySessionExpired();
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/**
 * Refresh the access-token cookie. Shared by the HTTP retry interceptor and
 * the Socket.IO client, which must refresh before retrying a rejected
 * handshake.
 */
export function refreshAccessToken(): Promise<unknown> {
  return attemptRefresh();
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error?.config as RetriableConfig | undefined;
    const status = error?.response?.status as number | undefined;

    if (status !== 401 || !config || config._retry || isAuthPath(config.url)) {
      return Promise.reject(error);
    }

    config._retry = true;
    try {
      await attemptRefresh();
      return apiClient(config);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);

function composeMessage(message: string, errors?: { message?: string }[]): string {
  if (!errors || errors.length === 0) return message;
  const details = errors.map((entry) => entry.message).filter(Boolean);
  return details.length > 0 ? `${message} ${details.join(' ')}`.trim() : message;
}

export function extractApiError(error: unknown): { message: string; status?: number } {
  if (axios.isAxiosError<ApiResponse<never>>(error)) {
    const data = error.response?.data;
    return {
      message: composeMessage(data?.message ?? error.message, data?.errors),
      status: error.response?.status,
    };
  }
  // RTK Query's `unwrap()` rejects with the base query's typed payload
  // ({ status, message, errors }) — a plain object. Without this branch every
  // API failure caught after `unwrap()` degraded to a generic "Unexpected
  // error", hiding the server's actual validation message.
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const payload = error as { status?: number; message?: string; errors?: { message?: string }[] };
    if (typeof payload.message === 'string') {
      return {
        message: composeMessage(payload.message, payload.errors),
        status: payload.status,
      };
    }
  }
  return { message: error instanceof Error ? error.message : 'Unexpected error' };
}