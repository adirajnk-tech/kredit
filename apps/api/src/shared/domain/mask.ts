/**
 * Masking for the admin portal. Staff see masked values by default; unmasking is a logged action.
 */
export function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return '•'.repeat(digits.length);
  const national = digits.slice(-10);
  return `${national.slice(0, 2)}${'x'.repeat(national.length - 4)}${national.slice(-2)}`;
}

export function maskEmail(email: string | null): string | null {
  if (!email) return null;
  const [name, domain] = email.split('@');
  if (!name || !domain) return 'x'.repeat(email.length);
  return `${name[0]}${'x'.repeat(Math.max(name.length - 1, 2))}@${domain}`;
}

export function maskUpi(vpa: string | null): string | null {
  if (!vpa) return null;
  const [name, bank] = vpa.split('@');
  if (!name || !bank) return 'x'.repeat(vpa.length);
  return `${name.slice(0, 2)}${'x'.repeat(Math.max(name.length - 2, 2))}@${bank}`;
}
