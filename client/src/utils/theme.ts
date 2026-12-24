import { useSyncExternalStore } from 'react';
import type { ThemePreference } from '@restaurant/shared';

/**
 * Application-wide appearance preference.
 *
 * The saved choice lives in localStorage as a cache so the first paint after a
 * refresh uses the right theme (see the inline script in index.html), and is
 * stored on the signed-in user's account so it follows them across devices.
 */
export const THEME_STORAGE_KEY = 'orderrail-theme-preference';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function readStored(): ThemePreference {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (value === 'LIGHT' || value === 'DARK' || value === 'SYSTEM') return value;
  } catch {
    // Storage can be blocked; fall back to the system theme.
  }
  return 'SYSTEM';
}

let current: ThemePreference = typeof window === 'undefined' ? 'SYSTEM' : readStored();
const listeners = new Set<() => void>();

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(DARK_QUERY).matches;
}

export function resolveTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference === 'DARK') return 'dark';
  if (preference === 'LIGHT') return 'light';
  return systemPrefersDark() ? 'dark' : 'light';
}

function apply(preference: ThemePreference, persist: boolean): void {
  if (typeof document === 'undefined') return;
  const resolved = resolveTheme(preference);
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.style.colorScheme = resolved;
  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Ignore storage failures; the in-memory state still applies.
    }
  }
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

/** Change the theme from the UI and persist it locally. */
export function setThemePreference(preference: ThemePreference): void {
  current = preference;
  apply(preference, true);
  notify();
}

/** Apply the saved account preference when a user signs in or refreshes. */
export function syncThemeFromServer(preference: ThemePreference | null | undefined): void {
  if (!preference) return;
  if (preference === current) return;
  current = preference;
  apply(preference, true);
  notify();
}

function handleSystemChange(): void {
  if (current !== 'SYSTEM') return;
  apply('SYSTEM', false);
  notify();
}

/** Call once before React renders. */
export function initTheme(): void {
  apply(current, false);
  if (typeof window !== 'undefined') {
    window.matchMedia(DARK_QUERY).addEventListener('change', handleSystemChange);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => 'SYSTEM' as ThemePreference,
  );
}

export function useResolvedTheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribe,
    () => resolveTheme(current),
    () => 'light' as const,
  );
}
