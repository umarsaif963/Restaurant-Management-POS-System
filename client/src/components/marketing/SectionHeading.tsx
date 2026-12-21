import type { ReactNode } from 'react';

interface SectionHeadingProps {
  eyebrow?: string;
  title: ReactNode;
  lede?: string;
  align?: 'left' | 'center';
  tone?: 'light' | 'dark';
  className?: string;
}

/** Eyebrow + display heading + lede, used at the top of every major section. */
export function SectionHeading({
  eyebrow,
  title,
  lede,
  align = 'left',
  tone = 'light',
  className = '',
}: SectionHeadingProps) {
  const centered = align === 'center';
  const dark = tone === 'dark';

  return (
    <div className={`${centered ? 'mx-auto max-w-3xl text-center' : 'max-w-2xl'} ${className}`}>
      {eyebrow ? (
        <p className={`eyebrow-plain ${dark ? '!text-clay-200' : ''}`}>{eyebrow}</p>
      ) : null}
      <h2
        className={`mt-4 font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] sm:text-4xl lg:text-[2.75rem] ${
          dark ? 'text-white' : 'text-forest-700'
        }`}
      >
        {title}
      </h2>
      {lede ? (
        <p
          className={`mt-5 text-base leading-relaxed sm:text-lg ${
            dark ? 'text-forest-100/75' : 'text-forest-900/65'
          }`}
        >
          {lede}
        </p>
      ) : null}
    </div>
  );
}
