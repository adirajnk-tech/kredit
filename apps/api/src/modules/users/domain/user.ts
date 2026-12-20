import { BusinessRuleError } from '../../../shared/domain/errors.js';
import type { Language, Role } from '../../../shared/domain/types.js';

export type UserStatus = 'active' | 'suspended' | 'deleted';

export interface User {
  id: string;
  authSubject: string;
  phoneE164: string | null;
  phoneHash: string | null;
  email: string | null;
  displayName: string | null;
  photoUrl: string | null;
  language: Language;
  area: string | null;
  homeLat: number | null;
  homeLng: number | null;
  roles: Role[];
  status: UserStatus;
  karmaFrozen: boolean;
  birthYear: number | null;
  adultDeclaredAt: Date | null;
  lastActiveAt: Date | null;
  inactivityWarnedAt: Date | null;
  emergencyContactName: string | null;
  emergencyContactEnc: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkerProfile {
  userId: string;
  headline: string | null;
  bio: string | null;
  skills: string[];
  radiusKm: number;
  isAvailable: boolean;
  lat: number | null;
  lng: number | null;
  upiVpa: string | null;
  yearsExperience: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export const hasRole = (user: User, role: Role) => user.roles.includes(role);

/** KREDIT is for adults only, so no child's personal data is ever processed (DPDP Act s.9). */
export const MIN_AGE = 18;

export function assertAdult(user: User): void {
  if (!user.adultDeclaredAt) {
    throw new BusinessRuleError(
      'age_confirmation_required',
      'Please confirm you are 18 or older in your profile first',
    );
  }
}

/** Year-only check; the person also confirms they are 18+, which covers the birthday year. */
export function isOldEnough(birthYear: number, now: Date): boolean {
  return now.getUTCFullYear() - birthYear >= MIN_AGE;
}

export function assertActive(user: User): void {
  if (user.status !== 'active') {
    throw new BusinessRuleError('account_inactive', 'This account is not active');
  }
}

/** UPI IDs look like name@bank. Lower-cased so one ID cannot be registered twice with different case. */
export function normalizeUpiVpa(raw: string): string | null {
  const vpa = raw.trim().toLowerCase();
  return /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,63}$/.test(vpa) ? vpa : null;
}

export const CONSENT_PURPOSES = ['terms', 'privacy', 'contacts', 'location', 'whatsapp'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
