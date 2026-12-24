import type { DateFormat, TimeFormat } from '@restaurant/shared';

export interface RegionalFormatSettings {
  timezone: string;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
}

function formatParts(
  date: Date,
  timezone: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormatPart[] | null {
  try {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone || 'UTC' }).formatToParts(
      date,
    );
  } catch {
    try {
      return new Intl.DateTimeFormat('en-US', options).formatToParts(date);
    } catch {
      return null;
    }
  }
}

function partValue(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((part) => part.type === type)?.value ?? '';
}

export function formatRegionalDate(date: Date, settings: RegionalFormatSettings): string {
  const parts = formatParts(date, settings.timezone, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  if (!parts) return date.toLocaleDateString();
  const year = partValue(parts, 'year');
  const month = partValue(parts, 'month').padStart(2, '0');
  const day = partValue(parts, 'day').padStart(2, '0');
  if (settings.dateFormat === 'DD/MM/YYYY') return `${day}/${month}/${year}`;
  if (settings.dateFormat === 'YYYY-MM-DD') return `${year}-${month}-${day}`;
  return `${month}/${day}/${year}`;
}

export function formatRegionalTime(date: Date, settings: RegionalFormatSettings): string {
  const is24 = settings.timeFormat === '24h';
  const parts = formatParts(
    date,
    settings.timezone,
    is24
      ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : { hour: '2-digit', minute: '2-digit', hour12: true },
  );
  if (!parts) return date.toLocaleTimeString();
  const hour = partValue(parts, 'hour').padStart(2, '0');
  const minute = partValue(parts, 'minute').padStart(2, '0');
  if (is24) return `${hour}:${minute}`;
  const period = partValue(parts, 'dayPeriod').toUpperCase();
  return `${hour}:${minute}${period ? ` ${period}` : ''}`;
}

export function formatRegionalDateTime(date: Date, settings: RegionalFormatSettings): string {
  return `${formatRegionalDate(date, settings)} · ${formatRegionalTime(date, settings)}`;
}
