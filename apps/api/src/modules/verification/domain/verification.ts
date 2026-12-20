import { DAY_MS } from '../../../shared/domain/clock.js';

/**
 * Verification levels, shown as badges. A worker can start with just a phone number; each check
 * adds trust and unlocks more. KREDIT never stores an Aadhaar number or a copy of an ID card:
 * a field agent looks at the ID (or its Secure QR) in person and records only that they did.
 *
 *   0 Phone     everyone, from sign-in
 *   1 Selfie    a clear face photo, checked by the team
 *   2 ID seen   a KREDIT field agent saw a government ID in person
 *   3 Police    a police verification certificate, checked by the team
 *   + Vouched   three people with good Karma vouch for them
 *   + Host verified   a host's property was checked once
 */
export const VERIFICATION_KINDS = ['selfie', 'id_seen', 'police', 'host_property'] as const;
export type VerificationKind = (typeof VERIFICATION_KINDS)[number];
export type VerificationStatus = 'pending' | 'approved' | 'rejected';

export type Badge = 'phone' | 'selfie' | 'id_seen' | 'police' | 'vouched' | 'host_verified';

export const VERIFICATION_POLICY = {
  /** Jobs a worker with no badge beyond phone may accept, so they can start right away. */
  unverifiedJobLimit: 3,
  vouchesNeeded: 3,
  voucherMinKarma: 100,
  voucherMinPaidJobs: 3,
  maxActiveVouchesGiven: 5,
  /** Karma lost by each voucher when someone they vouched for is suspended. */
  vouchPenalty: 15,
  validityDays: { selfie: 365, id_seen: 730, police: 365, host_property: 730 } as Record<
    VerificationKind,
    number
  >,
} as const;

export interface VerificationRecord {
  kind: VerificationKind;
  status: VerificationStatus;
  reviewedAt: Date | null;
  expiresAt: Date | null;
}

export function expiryFor(kind: VerificationKind, approvedAt: Date): Date {
  return new Date(approvedAt.getTime() + VERIFICATION_POLICY.validityDays[kind] * DAY_MS);
}

const isLive = (r: VerificationRecord, now: Date) =>
  r.status === 'approved' && (!r.expiresAt || r.expiresAt > now);

export function badgesFor(records: VerificationRecord[], activeVouches: number, now: Date) {
  const live = new Set(records.filter((r) => isLive(r, now)).map((r) => r.kind));
  const badges: Badge[] = ['phone'];
  if (live.has('selfie')) badges.push('selfie');
  if (live.has('id_seen')) badges.push('id_seen');
  if (live.has('police')) badges.push('police');
  if (activeVouches >= VERIFICATION_POLICY.vouchesNeeded) badges.push('vouched');
  if (live.has('host_property')) badges.push('host_verified');
  const level = live.has('police') ? 3 : live.has('id_seen') ? 2 : live.has('selfie') ? 1 : 0;
  return { level, badges };
}

/** Any badge beyond a phone number lets a worker take unlimited jobs. */
export const isVerifiedWorker = (badges: Badge[]) =>
  badges.some((b) => b === 'selfie' || b === 'id_seen' || b === 'police' || b === 'vouched');

/**
 * Refuses notes that look like an ID number (Aadhaar: 12 digits; PAN: AAAAA9999A; voter ID:
 * AAA9999999). Staff must record that they saw an ID, never the number itself.
 */
export function containsIdNumber(text: string): boolean {
  const compact = text.replace(/[\s-]/g, '');
  return (
    /\d{12}/.test(compact) ||
    /\b[A-Z]{5}\d{4}[A-Z]\b/i.test(text) ||
    /\b[A-Z]{3}\d{7}\b/i.test(text)
  );
}
