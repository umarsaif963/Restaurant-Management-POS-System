import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { CURRENCIES, type CurrencyInfo } from '@restaurant/shared';

interface CurrencySelectProps {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function matchesSearch(currency: CurrencyInfo, query: string): boolean {
  if (!query) return true;
  const haystack = normalize(
    `${currency.country} ${currency.name} ${currency.code} ${currency.symbol}`,
  );
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

/**
 * Searchable ISO 4217 currency picker.
 *
 * The editable value is always the three-letter code; country, currency name
 * and symbol are display/search metadata. Keyboard support: Arrow keys move
 * the highlighted option, Enter selects, Escape closes and returns focus.
 */
export function CurrencySelect({
  id,
  value,
  onChange,
  disabled = false,
  invalid = false,
  placeholder = 'Select a currency',
  className = '',
}: CurrencySelectProps) {
  const generatedId = useId();
  const fieldId = id ?? `${generatedId}-currency`;
  const listboxId = `${fieldId}-listbox`;
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const selected = useMemo(
    () => CURRENCIES.find((currency) => currency.code === value.toUpperCase()),
    [value],
  );

  const filtered = useMemo(() => {
    const needle = normalize(query.trim());
    return CURRENCIES.filter((currency) => matchesSearch(currency, needle));
  }, [query]);

  // Reset search and highlight whenever the popover opens.
  useEffect(() => {
    if (!open) return;
    setQuery('');
    const index = Math.max(
      0,
      CURRENCIES.findIndex((currency) => currency.code === value.toUpperCase()),
    );
    setActiveIndex(index);
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open, value]);

  // Close on outside interaction.
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [open]);

  // Keep the highlighted row visible while arrowing through a long list.
  useEffect(() => {
    if (!open) return;
    const option = document.getElementById(`${fieldId}-option-${activeIndex}`);
    option?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, fieldId]);

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function select(currency: CurrencyInfo) {
    onChange(currency.code);
    close();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
    }
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => Math.min(filtered.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const option = filtered[activeIndex];
      if (option) select(option);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={fieldId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-invalid={invalid || undefined}
        onClick={() => !disabled && setOpen((current) => !current)}
        onKeyDown={handleTriggerKeyDown}
        className={`input flex w-full items-center gap-2 py-2.5 text-left ${
          invalid ? 'border-red-300 focus:border-red-400 focus:ring-red-500/20' : ''
        } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        {selected ? (
          <>
            <span className="text-lg leading-none" aria-hidden="true">
              {selected.flag}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-900">
                {selected.code} — {selected.country}
              </span>
              <span className="block truncate text-xs text-slate-500">{selected.name}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-slate-700" aria-hidden="true">
              {selected.symbol}
            </span>
          </>
        ) : (
          <span className="min-w-0 flex-1 truncate text-sm text-slate-400">{placeholder}</span>
        )}
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-pop">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={
                  filtered[activeIndex] ? `${fieldId}-option-${activeIndex}` : undefined
                }
                aria-label="Search currencies by country, name or code"
                className="input py-2 pl-9 text-sm"
                placeholder="Search country, currency or code…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>
          <ul
            id={listboxId}
            role="listbox"
            aria-label="Currencies"
            className="max-h-64 overflow-y-auto p-1"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-slate-400">
                No currencies match “{query.trim()}”.
              </li>
            ) : (
              filtered.map((currency, index) => {
                const isSelected = currency.code === value.toUpperCase();
                const isActive = index === activeIndex;
                return (
                  <li key={currency.code} role="presentation">
                    <button
                      id={`${fieldId}-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      tabIndex={-1}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => select(currency)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                        isActive ? 'bg-brand-50' : 'bg-white'
                      }`}
                    >
                      <span className="w-6 shrink-0 text-center text-lg leading-none" aria-hidden="true">
                        {currency.flag}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {currency.country}
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                            {currency.code}
                          </span>
                        </span>
                        <span className="block truncate text-xs text-slate-500">{currency.name}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-sm font-semibold text-slate-700">
                          {currency.symbol}
                        </span>
                        <span className="block text-[10px] uppercase tracking-wide text-slate-400">
                          {currency.decimals} dec
                        </span>
                      </span>
                      <Check
                        className={`h-4 w-4 shrink-0 text-brand-600 ${
                          isSelected ? 'opacity-100' : 'opacity-0'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
