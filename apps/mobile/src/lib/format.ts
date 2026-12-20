/** Formatting for Indian users: rupees with Indian digit grouping, times in India Standard Time. */

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export const rupees = (paise: number) => inr.format(Math.round(paise / 100));

export const toPaise = (rupeesText: string): number | null => {
  const n = Number(rupeesText.replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};

const IST = 'Asia/Kolkata';

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: IST,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    timeZone: IST,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "in 2 h", "5 min ago", "3 days ago". */
export function relative(iso: string, now = Date.now()): string {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const future = diff > 0;
  const unit = (v: number, u: string) => (future ? `in ${v} ${u}` : `${v} ${u} ago`);
  if (abs < 60_000) return future ? 'in a moment' : 'just now';
  if (abs < 3_600_000) return unit(Math.round(abs / 60_000), 'min');
  if (abs < 86_400_000) return unit(Math.round(abs / 3_600_000), 'h');
  const days = Math.round(abs / 86_400_000);
  return unit(days, days === 1 ? 'day' : 'days');
}

export const km = (value: number) =>
  value < 1 ? `${Math.round(value * 1000)} m` : `${value.toFixed(1)} km`;

export const initials = (name: string | null | undefined) =>
  (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || '?';

/** Indian mobile numbers: accept 10 digits, +91 or 0 prefixes; return E.164 or null. */
export function normalizeIndianPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const local =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}
