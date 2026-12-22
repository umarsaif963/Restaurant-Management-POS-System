import type { ReactNode } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { APP_NAME, APP_VERSION } from '@/constants/routes';

/**
 * Centered branded shell for the standalone auth pages (login, forgot/reset
 * password), which render outside the main application layout.
 *
 * Content is centered and fits a normal desktop viewport without scrolling;
 * `overflow-y-auto` is a fallback so short viewports (or an open mobile
 * keyboard) scroll instead of clipping the form.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-x-hidden overflow-y-auto bg-gradient-to-br from-paper via-cream to-forest-100 px-4 py-10">
      {/* Decorations live in a clipped layer so they never extend the shell's
          scrollable area — the form itself is the only thing that can scroll. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 -right-24 h-96 w-96 rounded-full bg-forest-400/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-clay-300/25 blur-3xl" />
      </div>
      <div className="relative w-full max-w-md animate-slide-in-up">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-clay-500 text-white shadow-brand-glow ring-1 ring-clay-600/20">
            <UtensilsCrossed className="h-6 w-6" />
          </span>
          <div>
            <p className="text-xl font-bold tracking-tight text-forest-700">{APP_NAME}</p>
            <p className="mt-0.5 text-xs font-medium uppercase tracking-[0.16em] text-clay-600/90">
              {APP_NAME} &middot; v{APP_VERSION}
            </p>
          </div>
        </div>
        <div className="rounded-2xl border border-forest-900/10 bg-cream p-6 shadow-pop md:p-7">
          {children}
        </div>
      </div>
    </div>
  );
}