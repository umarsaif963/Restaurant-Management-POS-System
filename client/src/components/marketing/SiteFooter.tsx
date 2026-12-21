import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { APP_NAME } from '@/constants/routes';
import { BrandMark } from './SiteHeader';

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Features', to: '/features' },
      { label: 'Pricing', to: '/pricing' },
      { label: 'Get started', to: '/register' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Contact', to: '/contact' },
      { label: 'Sign in', to: '/login' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy', to: '/privacy' },
      { label: 'Terms', to: '/terms' },
    ],
  },
];

/** Deep-forest footer of the public site. */
export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden bg-forest-900 text-forest-200/75">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Link to="/" className="group flex w-fit items-center gap-3">
              <BrandMark tone="clay" />
              <span className="leading-tight">
                <span className="block text-[17px] font-extrabold tracking-[-0.02em] text-white">
                  {APP_NAME}
                </span>
                <span className="block text-[9px] font-semibold uppercase tracking-[0.22em] text-clay-300">
                  Restaurant OS
                </span>
              </span>
            </Link>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-forest-200/70">
              Point of sale, kitchen display, tables, inventory, purchasing, analytics and staff
              management - one workspace per restaurant, with strict separation between venues.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-full bg-clay-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-clay-400"
              >
                Create your workspace
              </Link>
              <Link
                to="/pricing"
                className="inline-flex items-center justify-center rounded-full border border-white/20 bg-transparent px-5 py-2.5 text-sm font-semibold text-white transition hover:border-white/40 hover:bg-white/5"
              >
                See pricing
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            {COLUMNS.map((column) => (
              <div key={column.title}>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-forest-200/50">
                  {column.title}
                </p>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {column.links.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="group inline-flex items-center gap-1 text-forest-100/75 transition hover:text-white"
                      >
                        {link.label}
                        <ArrowUpRight className="h-3 w-3 -translate-x-0.5 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-forest-200/55 sm:flex-row sm:items-center">
          <p>
            &copy; {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </p>
          <p>Built for service. Designed for speed.</p>
        </div>
      </div>
    </footer>
  );
}
