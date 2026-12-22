import type { ReactNode } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { APP_NAME } from '@/constants/routes';

interface LoginShellProps {
  children: ReactNode;
  illustration: ReactNode;
}

/**
 * Split-panel shell for the login page: a large white rounded container on a
 * light backdrop, with the brand at the top-left, the form in the left column
 * and an illustration in the right column. On small screens the form comes
 * first and the illustration stacks beneath it.
 */
export function LoginShell({ children, illustration }: LoginShellProps) {
  return (
    <div className="flex min-h-screen items-center justify-center overflow-x-hidden overflow-y-auto bg-paper px-3 py-6 sm:px-6 sm:py-10">
      <div className="w-full max-w-6xl animate-slide-in-up rounded-3xl border border-forest-900/10 bg-cream p-5 shadow-pop sm:p-8 lg:p-10">
        <header className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest-700 text-clay-300 shadow-sm ring-1 ring-forest-800/20 sm:h-12 sm:w-12">
            <UtensilsCrossed className="h-5 w-5 sm:h-6 sm:w-6" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold tracking-[-0.02em] text-forest-700 sm:text-xl">
              {APP_NAME}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-clay-600/90 sm:text-[11px]">
              Restaurant OS
            </p>
          </div>
        </header>

        <div className="mt-6 grid items-stretch gap-6 sm:mt-8 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-10">
          <div className="order-1 mx-auto w-full max-w-md self-center rounded-2xl border border-forest-900/10 bg-cream p-6 shadow-lifted sm:p-8 lg:mx-0">
            {children}
          </div>
          <div className="order-2 flex h-52 items-center justify-center overflow-hidden rounded-2xl bg-forest-100 sm:h-64 lg:h-auto lg:min-h-[420px]">
            <div className="flex h-full w-full items-center justify-center p-4">{illustration}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
