import { ValidationError } from './errors.js';

/**
 * Normalises an Indian mobile number to E.164 (+91XXXXXXXXXX).
 * Accepts "98765 43210", "098765-43210", "+91 98765 43210" and "919876543210".
 * Returns null for anything that is not a valid Indian mobile number.
 */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  let national: string;
  if (digits.startsWith('+91')) national = digits.slice(3);
  else if (digits.startsWith('91') && digits.length === 12) national = digits.slice(2);
  else if (digits.startsWith('0') && digits.length === 11) national = digits.slice(1);
  else national = digits;
  return /^[6-9]\d{9}$/.test(national) ? `+91${national}` : null;
}

export function requireIndianMobile(raw: string): string {
  const phone = normalizeIndianMobile(raw);
  if (!phone) throw new ValidationError('Enter a valid Indian mobile number', { field: 'phone' });
  return phone;
}
