import type { Actor, AppContext } from '../../../application/context.js';
import type { Repositories } from '../../../application/repositories.js';
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { normalizeIndianMobile } from '../../../shared/domain/phone.js';
import type { Language } from '../../../shared/domain/types.js';
import { newId } from '../../../shared/security/crypto.js';
import { phoneHash } from '../../identity/application/auth.js';
import { recordLocation } from '../../trust-safety/application/risk.js';
import {
  assertAdult,
  type ConsentPurpose,
  isOldEnough,
  normalizeUpiVpa,
  type User,
} from '../domain/user.js';

export async function getMe(ctx: AppContext, actor: Actor) {
  const user = await requireUser(ctx, actor.userId);
  const [worker, consents] = await Promise.all([
    ctx.repos.workerProfiles.findByUserId(user.id),
    ctx.repos.consents.latest(user.id),
  ]);
  return { user, worker, consents };
}

export async function requireUser(ctx: AppContext, userId: string): Promise<User> {
  const user = await ctx.repos.users.findById(userId);
  if (!user || user.status === 'deleted') throw new NotFoundError('User', userId);
  return user;
}

export interface ProfileUpdate {
  displayName?: string;
  photoUrl?: string | null;
  language?: Language;
  area?: string | null;
  home?: { lat: number; lng: number } | null;
  /** Year of birth, with `confirmAdult: true` (the person states they are 18 or older). */
  birthYear?: number;
  confirmAdult?: boolean;
}

export async function updateProfile(ctx: AppContext, actor: Actor, input: ProfileUpdate) {
  const user = await requireUser(ctx, actor.userId);
  const now = ctx.clock.now();
  let age: { birthYear?: number; adultDeclaredAt?: Date } = {};
  if (input.birthYear !== undefined || input.confirmAdult !== undefined) {
    const birthYear = input.birthYear ?? user.birthYear;
    if (!birthYear || !input.confirmAdult) {
      throw new ValidationError('Give your year of birth and confirm you are 18 or older', {
        field: 'birthYear',
      });
    }
    if (!isOldEnough(birthYear, now)) {
      throw new BusinessRuleError('under_18', 'KREDIT is only for people aged 18 and older');
    }
    age = { birthYear, adultDeclaredAt: user.adultDeclaredAt ?? now };
  }
  return ctx.repos.users.update(
    actor.userId,
    {
      displayName: input.displayName?.trim(),
      photoUrl: input.photoUrl,
      language: input.language,
      area: input.area,
      ...(input.home !== undefined
        ? { homeLat: input.home?.lat ?? null, homeLng: input.home?.lng ?? null }
        : {}),
      ...age,
    },
    now,
  );
}

export interface WorkerProfileInput {
  headline?: string | null;
  bio?: string | null;
  skills?: string[];
  radiusKm?: number;
  location?: { lat: number; lng: number };
  upiVpa?: string | null;
  yearsExperience?: number | null;
}

/** Creates or updates the worker profile, adding the worker role on first use. */
export async function upsertWorkerProfile(
  ctx: AppContext,
  actor: Actor,
  input: WorkerProfileInput,
) {
  const now = ctx.clock.now();
  const user = await requireUser(ctx, actor.userId);
  if (!user.displayName) {
    throw new BusinessRuleError('profile_incomplete', 'Add your name before setting up work');
  }
  assertAdult(user);
  if (input.skills && !(await ctx.repos.categories.existAll(input.skills))) {
    throw new ValidationError('One or more skills are not valid categories', { field: 'skills' });
  }
  let upiVpa: string | null | undefined;
  if (input.upiVpa !== undefined) {
    upiVpa = input.upiVpa === null ? null : normalizeUpiVpa(input.upiVpa);
    if (input.upiVpa !== null && !upiVpa) {
      throw new ValidationError('Enter a valid UPI ID, like name@bank', { field: 'upiVpa' });
    }
  }

  return ctx.uow.run(async (repos) => {
    if (upiVpa) {
      const owner = await repos.workerProfiles.findByUpiVpa(upiVpa);
      if (owner && owner.userId !== actor.userId) {
        throw new ConflictError('This UPI ID is already linked to another worker');
      }
    }
    await repos.users.addRole(actor.userId, 'worker', now);
    return repos.workerProfiles.upsert(
      actor.userId,
      {
        headline: input.headline,
        bio: input.bio,
        skills: input.skills ? [...new Set(input.skills)] : undefined,
        radiusKm: input.radiusKm,
        lat: input.location?.lat,
        lng: input.location?.lng,
        upiVpa,
        yearsExperience: input.yearsExperience,
      },
      now,
    );
  });
}

export interface ReportedLocation {
  lat: number;
  lng: number;
  accuracyM?: number | null;
  mocked?: boolean;
}

export async function setAvailability(
  ctx: AppContext,
  actor: Actor,
  input: { isAvailable: boolean; location?: ReportedLocation },
) {
  const profile = await ctx.repos.workerProfiles.findByUserId(actor.userId);
  if (!profile) throw new BusinessRuleError('not_a_worker', 'Set up your worker profile first');
  if (input.isAvailable) {
    const lat = input.location?.lat ?? profile.lat;
    if (lat === null || profile.skills.length === 0 || !profile.upiVpa) {
      throw new BusinessRuleError(
        'worker_profile_incomplete',
        'Add your skills, location and UPI ID before going available',
      );
    }
  }
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    if (input.location) await recordWorkerLocation(repos, actor.userId, now, input.location);
    return repos.workerProfiles.upsert(
      actor.userId,
      { isAvailable: input.isAvailable, lat: input.location?.lat, lng: input.location?.lng },
      now,
    );
  });
}

async function recordWorkerLocation(
  repos: Repositories,
  userId: string,
  now: Date,
  location: ReportedLocation,
) {
  return recordLocation(repos, now, {
    userId,
    lat: location.lat,
    lng: location.lng,
    accuracyM: location.accuracyM ?? null,
    mocked: location.mocked ?? false,
    source: 'availability',
  });
}

/** Periodic location from an available worker's app; keeps matching fresh and feeds fraud checks. */
export async function updateWorkerLocation(
  ctx: AppContext,
  actor: Actor,
  location: ReportedLocation,
) {
  const profile = await ctx.repos.workerProfiles.findByUserId(actor.userId);
  if (!profile) throw new BusinessRuleError('not_a_worker', 'Set up your worker profile first');
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const tier = await recordWorkerLocation(repos, actor.userId, now, location);
    await repos.workerProfiles.upsert(actor.userId, { lat: location.lat, lng: location.lng }, now);
    return { recordedAt: now, riskTier: tier };
  });
}

export async function recordConsent(
  ctx: AppContext,
  actor: Actor,
  input: { purpose: ConsentPurpose; version: string; granted: boolean },
) {
  const now = ctx.clock.now();
  await ctx.uow.run(async (repos) => {
    await repos.consents.record({ id: newId(), userId: actor.userId, ...input, now });
    // Withdrawing contacts consent deletes the uploaded contact hashes immediately (DPDP).
    if (input.purpose === 'contacts' && !input.granted)
      await repos.contacts.deleteAll(actor.userId);
  });
  return ctx.repos.consents.latest(actor.userId);
}

export const MAX_CONTACTS_PER_SYNC = 5000;

/**
 * Replaces the caller's contact list. Numbers arrive over TLS, are normalised and peppered-hashed
 * here, and the raw numbers are never stored or logged.
 */
export async function syncContacts(ctx: AppContext, actor: Actor, input: { phones: string[] }) {
  if (!(await ctx.repos.consents.isGranted(actor.userId, 'contacts'))) {
    throw new BusinessRuleError('consent_required', 'Allow contact matching first');
  }
  if (input.phones.length > MAX_CONTACTS_PER_SYNC) {
    throw new ValidationError(`At most ${MAX_CONTACTS_PER_SYNC} contacts per sync`);
  }
  const hashes = input.phones
    .map(normalizeIndianMobile)
    .filter((p): p is string => p !== null)
    .map((p) => phoneHash(ctx.settings.hashPepper, p));
  const stored = await ctx.uow.run((repos) =>
    repos.contacts.replaceAll(actor.userId, hashes, ctx.clock.now()),
  );
  return { received: input.phones.length, matchedFormat: hashes.length, stored };
}

/**
 * Account deletion (Play Store, App Store and DPDP requirement). Personal data is erased;
 * the pseudonymous id stays on ledgers, payments and ratings so other users' histories hold.
 */
export async function deleteAccount(ctx: AppContext, actor: Actor) {
  const now = ctx.clock.now();
  await ctx.uow.run((repos) => eraseUser(repos, actor.userId, now));
}

/** Erases personal data for one user. Shared by self-deletion and the inactivity sweep. */
export async function eraseUser(repos: Repositories, userId: string, now: Date) {
  await repos.contacts.deleteAll(userId);
  await repos.workerProfiles.deleteForUser(userId);
  await repos.sessions.revokeAllForUser(userId, now);
  await repos.places.deleteReviewsBy(userId);
  await repos.reports.clearDetailsBy(userId, now);
  await repos.skills.hideAllFor(userId, now);
  await repos.rides.cancelOpenFor(userId, now);
  await repos.users.anonymize(userId, now);
}
