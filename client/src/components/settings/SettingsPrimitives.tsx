import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

/** Shared building blocks for the full-page settings sections. */

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-clay-500/40 ${
        checked ? 'border-clay-500 bg-clay-500' : 'border-forest-900/15 bg-forest-900/10'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}

export function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0 ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-700">{label}</p>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-forest-900/55">{description}</p>
        )}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
    </div>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-forest-900/[0.08] bg-cream shadow-card">
      {children}
    </section>
  );
}

export function SettingsRow({
  title,
  description,
  divided = true,
  children,
}: {
  title: string;
  description?: string;
  divided?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`grid gap-5 px-5 py-6 sm:px-6 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)] lg:gap-8 ${
        divided ? 'border-t border-forest-900/[0.06]' : ''
      }`}
    >
      <div>
        <h2 className="text-base font-bold tracking-tight text-forest-950">{title}</h2>
        {description && (
          <p className="mt-1 text-sm leading-relaxed text-forest-900/55">{description}</p>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function ErrorText({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-600">
      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{message}</span>
    </p>
  );
}
