import type { Actor, AppContext } from '../../../application/context.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { ValidationError } from '../../../shared/domain/errors.js';
import { normalizeIndianMobile } from '../../../shared/domain/phone.js';
import { eraseUser, requireUser } from './profile.js';

/**
 * Data-protection use cases (DPDP Act 2023 and DPDP Rules 2025): the right to access a copy of
 * your data, an encrypted emergency contact, and erasure of long-inactive accounts.
 */
export const PRIVACY_POLICY = {
  /** Accounts unused this long are warned, then erased. */
  inactiveAfterMs: 3 * 365 * DAY_MS,
  /** Time between the warning and the erasure (the Rules require at least 48 hours). */
  noticeMs: 30 * DAY_MS,
  sweepBatch: 200,
} as const;

/** Saves (or clears) the person's emergency contact. The number is encrypted at rest. */
export async function setEmergencyContact(
  ctx: AppContext,
  actor: Actor,
  input: { name: string; phone: string } | null,
) {
  await requireUser(ctx, actor.userId);
  const now = ctx.clock.now();
  if (!input) {
    await ctx.repos.users.update(
      actor.userId,
      { emergencyContactName: null, emergencyContactEnc: null },
      now,
    );
    return { name: null, phone: null };
  }
  const phone = normalizeIndianMobile(input.phone);
  if (!phone) throw new ValidationError('Enter a valid Indian mobile number', { field: 'phone' });
  const self = await ctx.repos.users.findById(actor.userId);
  if (self?.phoneE164 === phone) {
    throw new ValidationError('Choose someone other than yourself', { field: 'phone' });
  }
  await ctx.repos.users.update(
    actor.userId,
    { emergencyContactName: input.name.trim(), emergencyContactEnc: ctx.cipher.encrypt(phone) },
    now,
  );
  return { name: input.name.trim(), phone };
}

export async function getEmergencyContact(ctx: AppContext, userId: string) {
  const user = await ctx.repos.users.findById(userId);
  if (!user?.emergencyContactEnc) return null;
  return { name: user.emergencyContactName, phone: ctx.cipher.decrypt(user.emergencyContactEnc) };
}

/**
 * A machine-readable copy of everything KREDIT holds about the caller (right to access).
 * Contact uploads are stored only as one-way hashes, so only their count is returned.
 */
export async function exportMyData(ctx: AppContext, actor: Actor) {
  const user = await requireUser(ctx, actor.userId);
  const now = ctx.clock.now();
  const [
    worker,
    consents,
    contactCount,
    postedTasks,
    workedTasks,
    karma,
    ratingsReceived,
    tickets,
    verifications,
    emergency,
    ridesDriven,
    ridesJoined,
    skills,
    placeReviews,
    reportsSent,
  ] = await Promise.all([
    ctx.repos.workerProfiles.findByUserId(user.id),
    ctx.repos.consents.latest(user.id),
    ctx.repos.contacts.count(user.id),
    ctx.repos.tasks.list({ userId: user.id, as: 'customer', limit: 500 }),
    ctx.repos.tasks.list({ userId: user.id, as: 'worker', limit: 500 }),
    ctx.repos.karma.listSince(user.id, new Date(0)),
    ctx.repos.ratings.listReceived(user.id, 500),
    ctx.repos.tickets.listForUser(user.id, 200),
    ctx.repos.verifications.listForUser(user.id),
    getEmergencyContact(ctx, user.id),
    ctx.repos.rides.listByDriver(user.id, 500),
    ctx.repos.rides.listBookedBy(user.id, 500),
    ctx.repos.skills.listByUser(user.id),
    ctx.repos.places.listReviewsBy(user.id),
    ctx.repos.reports.listByReporter(user.id),
  ]);
  return {
    exportedAt: now,
    format: 'kredit-export-v1',
    account: {
      id: user.id,
      displayName: user.displayName,
      phone: user.phoneE164,
      email: user.email,
      language: user.language,
      area: user.area,
      roles: user.roles,
      birthYear: user.birthYear,
      adultConfirmedAt: user.adultDeclaredAt,
      createdAt: user.createdAt,
      lastActiveAt: user.lastActiveAt,
    },
    emergencyContact: emergency,
    workerProfile: worker,
    consents,
    contactsUploaded: { count: contactCount, note: 'Stored only as one-way hashes' },
    tasksPosted: postedTasks,
    tasksWorked: workedTasks,
    karmaHistory: karma.map((k) => ({ points: k.points, reason: k.reason, at: k.createdAt })),
    ratingsReceived: ratingsReceived.map((r) => ({
      stars: r.stars,
      comment: r.comment,
      at: r.createdAt,
    })),
    rides: {
      driven: ridesDriven.map((r) => ({
        from: r.fromLabel,
        to: r.toLabel,
        departAt: r.departAt,
        status: r.status,
      })),
      joined: ridesJoined.map((r) => ({ from: r.fromLabel, to: r.toLabel, departAt: r.departAt })),
    },
    skillListings: skills.map((l) => ({ title: l.title, exchange: l.exchange, status: l.status })),
    placeReviews: placeReviews.map((r) => ({
      placeId: r.placeId,
      perspective: r.perspective,
      stars: r.stars,
      comment: r.comment,
      at: r.updatedAt,
    })),
    reportsSent: reportsSent.map((r) => ({
      about: r.targetType,
      reason: r.reason,
      details: r.details,
      status: r.status,
      at: r.createdAt,
    })),
    supportRequests: tickets.map((t) => ({
      reference: t.reference,
      kind: t.kind,
      subject: t.subject,
      status: t.status,
      createdAt: t.createdAt,
    })),
    verificationChecks: verifications.map((v) => ({
      kind: v.kind,
      status: v.status,
      submittedAt: v.createdAt,
      expiresAt: v.expiresAt,
    })),
  };
}

/**
 * Daily job: warn accounts unused for three years, then erase them after the notice period
 * if the person still has not come back. Signing in clears the warning.
 */
export async function sweepInactiveAccounts(ctx: AppContext) {
  const now = ctx.clock.now();
  const cutoff = new Date(now.getTime() - PRIVACY_POLICY.inactiveAfterMs);
  const toWarn = await ctx.repos.users.listInactive(cutoff, false, PRIVACY_POLICY.sweepBatch);
  for (const user of toWarn) {
    await ctx.repos.users.update(user.id, { inactivityWarnedAt: now }, now);
    await ctx.notifier
      .notify(user.id, {
        title: 'We miss you at KREDIT',
        body: 'Your account has not been used for a long time. Open the app within 30 days to keep it, or it will be deleted.',
        data: { type: 'inactivity_warning' },
      })
      .catch(() => undefined);
  }
  const warned = await ctx.repos.users.listInactive(cutoff, true, PRIVACY_POLICY.sweepBatch);
  let erased = 0;
  for (const user of warned) {
    const warnedAt = user.inactivityWarnedAt;
    if (!warnedAt || now.getTime() - warnedAt.getTime() < PRIVACY_POLICY.noticeMs) continue;
    await ctx.uow.run((repos) => eraseUser(repos, user.id, now));
    erased++;
  }
  return { warned: toWarn.length, erased };
}
