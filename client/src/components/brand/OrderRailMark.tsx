interface OrderRailMarkProps {
  className?: string;
}

/**
 * OrderRail brand mark: a rounded emerald tile with a stylized rail/track
 * glyph. The mark is intentionally flat (no gradients) so it stays crisp at
 * every size and blends with the dark sidebar and light auth surfaces.
 */
export function OrderRailMark({ className = 'h-9 w-9' }: OrderRailMarkProps) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-950/30 ring-1 ring-white/10 ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none">
        <path
          d="M6 4.5v15M12 4.5v15M18 4.5v15"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M4.5 8.25h15M4.5 15.75h15"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
