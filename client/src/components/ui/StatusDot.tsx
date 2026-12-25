export type StatusTone = 'green' | 'amber' | 'red' | 'slate';

const TONES: Record<StatusTone, string> = {
  green: 'bg-forest-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  slate: 'bg-slate-400',
};

const SIZES = {
  md: 'h-2.5 w-2.5',
  sm: 'h-2 w-2',
} as const;

interface StatusDotProps {
  tone: StatusTone;
  pulse?: boolean;
  size?: keyof typeof SIZES;
}

export function StatusDot({ tone, pulse = false, size = 'md' }: StatusDotProps) {
  return (
    <span className={`relative inline-flex ${SIZES[size]}`}>
      {pulse && (
        <span
          className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${TONES[tone]}`}
        />
      )}
      <span className={`relative inline-flex rounded-full ${SIZES[size]} ${TONES[tone]}`} />
    </span>
  );
}
