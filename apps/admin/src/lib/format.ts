const IST: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata' };

export const rupees = (paise: number | null | undefined) =>
  paise == null ? '—' : `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export const dateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        ...IST,
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export const date = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString('en-IN', {
        ...IST,
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

/** "in 3 hours", "2 days ago". */
export function relative(iso: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const units: [number, string][] = [
    [86_400_000, 'day'],
    [3_600_000, 'hour'],
    [60_000, 'minute'],
  ];
  for (const [ms, unit] of units) {
    if (abs >= ms) {
      const n = Math.round(abs / ms);
      const label = `${n} ${unit}${n === 1 ? '' : 's'}`;
      return diff > 0 ? `in ${label}` : `${label} ago`;
    }
  }
  return 'just now';
}

export const humanize = (value: string) =>
  value.replace(/[_.]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export const percent = (ratio: number | null) =>
  ratio == null ? '—' : `${Math.round(ratio * 100)}%`;
