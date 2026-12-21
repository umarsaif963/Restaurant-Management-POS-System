import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

interface CtaBandProps {
  title: string;
  lede?: string;
  primaryLabel?: string;
  primaryTo?: string;
  secondaryLabel?: string;
  secondaryTo?: string;
}

/**
 * Closing conversion band on deep forest green, reused at the bottom of every
 * marketing page.
 */
export function CtaBand({
  title,
  lede,
  primaryLabel = 'Create your workspace',
  primaryTo = '/register',
  secondaryLabel,
  secondaryTo = '/contact',
}: CtaBandProps) {
  return (
    <section className="relative overflow-hidden bg-forest-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-45%] h-[460px] w-[760px] -translate-x-1/2 rounded-full bg-forest-500/20 blur-3xl"
      />

      <div className="relative mx-auto max-w-4xl px-5 py-20 text-center sm:px-6 lg:py-24">
        <p className="eyebrow-plain !text-clay-300">Start free</p>
        <h2 className="mt-4 font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl">
          {title}
        </h2>
        {lede ? (
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-forest-100/70 sm:text-lg">
            {lede}
          </p>
        ) : null}

        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to={primaryTo}
            className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-clay-500 px-6 py-3 text-base font-semibold text-white shadow-sm shadow-clay-950/20 transition hover:bg-clay-400 sm:w-auto"
          >
            {primaryLabel}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          {secondaryLabel ? (
            <Link
              to={secondaryTo}
              className="inline-flex w-full items-center justify-center rounded-full border border-white/20 bg-white/[0.04] px-6 py-3 text-base font-semibold text-white transition hover:border-white/40 hover:bg-white/[0.08] sm:w-auto"
            >
              {secondaryLabel}
            </Link>
          ) : null}
        </div>

        <p className="mt-6 text-sm text-forest-200/55">
          No credit card required &middot; Your workspace is ready in minutes
        </p>
      </div>
    </section>
  );
}
