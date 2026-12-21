import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, UtensilsCrossed, X, ArrowRight } from 'lucide-react';
import { APP_NAME } from '@/constants/routes';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Features', to: '/features' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

/** Brand mark shared by the navbar, footer and mobile drawer. */
export function BrandMark({
  size = 'md',
  tone = 'forest',
}: {
  size?: 'sm' | 'md';
  tone?: 'forest' | 'clay';
}) {
  const box = size === 'sm' ? 'h-8 w-8 rounded-full' : 'h-10 w-10 rounded-full';
  const icon = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';
  const palette =
    tone === 'clay'
      ? 'bg-clay-500 text-white ring-clay-600/20'
      : 'bg-forest-700 text-clay-300 ring-forest-800/20';
  return (
    <span
      className={`flex ${box} shrink-0 items-center justify-center shadow-sm ring-1 ${palette}`}
    >
      <UtensilsCrossed className={icon} />
    </span>
  );
}

/**
 * Sticky public-site navbar: solid warm-white bar with a hairline border.
 * Fully separate from the authenticated application shell.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);

  // Lock body scroll while the mobile drawer is open.
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-forest-900/[0.07] bg-cream/95 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center gap-3 px-5 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="group flex shrink-0 items-center gap-3"
          aria-label={`${APP_NAME} home`}
        >
          <BrandMark />
          <span className="leading-tight">
            <span className="block text-[17px] font-extrabold tracking-[-0.02em] text-forest-700">
              {APP_NAME}
            </span>
            <span className="block text-[9px] font-semibold uppercase tracking-[0.22em] text-clay-600/90">
              Restaurant OS
            </span>
          </span>
        </Link>

        <nav className="mx-auto hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `relative rounded-lg px-4 py-2 text-sm transition-colors ${
                  isActive
                    ? 'font-semibold text-forest-700'
                    : 'font-medium text-forest-900/60 hover:text-forest-700'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {link.label}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-4 -bottom-0.5 h-[2px] rounded-full bg-clay-500 transition-transform duration-200 ${
                      isActive ? 'scale-x-100' : 'scale-x-0'
                    }`}
                  />
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-5 lg:flex">
          <Link
            to="/login"
            className="text-sm font-semibold text-forest-900/70 transition hover:text-forest-700"
          >
            Sign in
          </Link>
          <Link
            to="/register"
            className="group inline-flex items-center gap-2 rounded-full bg-clay-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-clay-600/20 transition hover:bg-clay-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-clay-500/40 focus-visible:ring-offset-2"
          >
            Get started
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <button
          type="button"
          className="ml-auto rounded-lg p-2 text-forest-700 transition hover:bg-forest-50 lg:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {open ? (
        <div className="max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-forest-900/[0.07] bg-cream lg:hidden">
          <nav className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 sm:px-6" aria-label="Mobile">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-3 text-base font-medium transition ${
                    isActive
                      ? 'bg-forest-100 text-forest-700'
                      : 'text-forest-900/75 hover:bg-forest-50'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-forest-900/[0.07] pt-4">
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-full border border-forest-200 bg-white px-4 py-2.5 text-sm font-semibold text-forest-700 transition hover:bg-forest-50"
                onClick={() => setOpen(false)}
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-clay-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-clay-600"
                onClick={() => setOpen(false)}
              >
                Get started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
