import type { Actor, AppContext } from '../../../application/context.js';
import type { Repositories } from '../../../application/repositories.js';
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import { currentScore } from '../../karma/application/karma.js';
import type { StaffActor } from '../../staff/application/ports.js';
import { requirePermission, staffAudit } from '../../staff/application/staff-auth.js';
import { assertOwnedUrls } from '../../uploads/application/uploads.js';
import {
  type Badge,
  badgesFor,
  containsIdNumber,
  expiryFor,
  isVerifiedWorker,
  VERIFICATION_POLICY,
  type VerificationKind,
} from '../domain/verification.js';

/** Badges and level for many users at once (matching, cards). */
export async function badgesForUsers(repos: Repositories, userIds: string[], now: Date) {
  const result = new Map<string, { level: number; badges: Badge[] }>();
  if (!userIds.length) return result;
  const [records, vouchCounts] = await Promise.all([
    repos.verifications.listForUsers(userIds),
    repos.vouches.countActiveFor(userIds),
  ]);
  for (const id of userIds) {
    result.set(
      id,
      badgesFor(
        records.filter((r) => r.userId === id),
        vouchCounts.get(id) ?? 0,
        now,
      ),
    );
  }
  return result;
}

export async function badgesForUser(repos: Repositories, userId: string, now: Date) {
  return (await badgesForUsers(repos, [userId], now)).get(userId)!;
}

/**
 * New workers can start straight away, but after a few jobs they need one check (a selfie,
 * an ID seen in person, police verification, or three vouches). Runs inside the accept transaction.
 */
export async function assertCanTakeJob(repos: Repositories, workerId: string, now: Date) {
  const { badges } = await badgesForUser(repos, workerId, now);
  if (isVerifiedWorker(badges)) return;
  const taken = await repos.tasks.countAssignedTo(workerId);
  if (taken >= VERIFICATION_POLICY.unverifiedJobLimit) {
    throw new BusinessRuleError(
      'verification_required',
      `You have done ${taken} jobs. Add a selfie or get verified to keep taking jobs.`,
      { limit: VERIFICATION_POLICY.unverifiedJobLimit },
    );
  }
}

const presentCheck = (v: {
  id: string;
  kind: VerificationKind;
  status: string;
  reference: string | null;
  note: string | null;
  createdAt: Date;
  reviewedAt: Date | null;
  expiresAt: Date | null;
}) => ({
  id: v.id,
  kind: v.kind,
  status: v.status,
  reference: v.reference,
  note: v.status === 'rejected' ? v.note : null,
  submittedAt: v.createdAt,
  reviewedAt: v.reviewedAt,
  expiresAt: v.expiresAt,
});

export async function getMyVerification(ctx: AppContext, actor: Actor) {
  const now = ctx.clock.now();
  const [records, vouchCounts, taken] = await Promise.all([
    ctx.repos.verifications.listForUser(actor.userId),
    ctx.repos.vouches.countActiveFor([actor.userId]),
    ctx.repos.tasks.countAssignedTo(actor.userId),
  ]);
  const vouches = vouchCounts.get(actor.userId) ?? 0;
  const { level, badges } = badgesFor(records, vouches, now);
  const verified = isVerifiedWorker(badges);
  return {
    level,
    badges,
    checks: records.map(presentCheck),
    vouches: { received: vouches, needed: VERIFICATION_POLICY.vouchesNeeded },
    jobsLeftBeforeCheck: verified
      ? null
      : Math.max(0, VERIFICATION_POLICY.unverifiedJobLimit - taken),
  };
}

async function submit(
  ctx: AppContext,
  actor: Actor,
  kind: 'selfie' | 'police',
  input: { photoUrl: string; reference?: string | null },
) {
  assertOwnedUrls(ctx, [input.photoUrl]);
  if (input.reference && containsIdNumber(input.reference)) {
    throw new ValidationError('Do not enter an Aadhaar, PAN or voter ID number here', {
      field: 'reference',
    });
  }
  if (await ctx.repos.verifications.hasPending(actor.userId, kind)) {
    throw new ConflictError('This is already waiting for review');
  }
  const created = await ctx.repos.verifications.create({
    id: newId(),
    userId: actor.userId,
    kind,
    status: 'pending',
    evidenceUrl: input.photoUrl,
    reference: input.reference?.trim() || null,
    note: null,
    expiresAt: null,
    createdAt: ctx.clock.now(),
  });
  return presentCheck(created);
}

export const submitSelfie = (ctx: AppContext, actor: Actor, input: { photoUrl: string }) =>
  submit(ctx, actor, 'selfie', input);

export const submitPoliceCertificate = (
  ctx: AppContext,
  actor: Actor,
  input: { photoUrl: string; reference?: string | null },
) => submit(ctx, actor, 'police', input);

/** "I know this worker and vouch for their work." Only people with real history can vouch. */
export async function vouchFor(ctx: AppContext, actor: Actor, workerId: string) {
  if (workerId === actor.userId)
    throw new BusinessRuleError('self_vouch', 'You cannot vouch for yourself');
  const now = ctx.clock.now();
  const worker = await ctx.repos.users.findById(workerId);
  if (worker?.status !== 'active' || !worker.roles.includes('worker'))
    throw new NotFoundError('Worker', workerId);
  const [score, stats, given, sharedDevice] = await Promise.all([
    currentScore(ctx.repos, actor.userId, now),
    ctx.repos.karma.workerStats(actor.userId, now),
    ctx.repos.vouches.countActiveBy(actor.userId),
    ctx.repos.devices.shareDevice(actor.userId, workerId),
  ]);
  if (
    score < VERIFICATION_POLICY.voucherMinKarma ||
    stats.lifetimePaidJobs < VERIFICATION_POLICY.voucherMinPaidJobs
  ) {
    throw new BusinessRuleError(
      'cannot_vouch_yet',
      `You can vouch once you have ${VERIFICATION_POLICY.voucherMinKarma} Karma and ${VERIFICATION_POLICY.voucherMinPaidJobs} paid jobs`,
    );
  }
  if (sharedDevice)
    throw new BusinessRuleError(
      'shared_device',
      'You cannot vouch for an account used on your phone',
    );
  const existing = await ctx.repos.vouches.find(actor.userId, workerId);
  if (existing && !existing.revokedAt) throw new ConflictError('You already vouch for this worker');
  if (given >= VERIFICATION_POLICY.maxActiveVouchesGiven) {
    throw new BusinessRuleError(
      'too_many_vouches',
      `You can vouch for at most ${VERIFICATION_POLICY.maxActiveVouchesGiven} people at a time`,
    );
  }
  if (existing) await ctx.repos.vouches.reactivate(existing.id);
  else await ctx.repos.vouches.create({ id: newId(), voucherId: actor.userId, workerId, now });
  return { vouched: true };
}

export async function withdrawVouch(ctx: AppContext, actor: Actor, workerId: string) {
  if (!(await ctx.repos.vouches.revoke(actor.userId, workerId, ctx.clock.now()))) {
    throw new NotFoundError('Vouch');
  }
}

/** When a worker is suspended, everyone who vouched for them loses a little Karma. */
export async function penalizeVouchers(repos: Repositories, workerId: string, now: Date) {
  const vouchers = await repos.vouches.activeVouchersOf(workerId);
  for (const voucherId of vouchers) {
    await repos.karma.append({
      id: newId(),
      userId: voucherId,
      source: 'vouch',
      sourceId: null,
      points: -VERIFICATION_POLICY.vouchPenalty,
      weights: { workerId },
      reason: 'Someone you vouched for was suspended',
      createdAt: now,
    });
    await repos.vouches.revoke(voucherId, workerId, now);
  }
  return vouchers.length;
}

// ---- Admin portal ----

export async function listVerificationQueue(ctx: AppContext, staff: StaffActor, limit = 100) {
  requirePermission(staff, 'verification.review');
  const rows = await ctx.repos.verifications.listByStatus('pending', Math.min(limit, 200));
  return rows.map((r) => ({ ...presentCheck(r), userId: r.userId, evidenceUrl: r.evidenceUrl }));
}

export async function reviewVerification(
  ctx: AppContext,
  staff: StaffActor,
  id: string,
  input: { approve: boolean; note?: string },
) {
  requirePermission(staff, 'verification.review');
  const row = await ctx.repos.verifications.findById(id);
  if (!row) throw new NotFoundError('Verification', id);
  if (row.status !== 'pending') throw new ConflictError('This check was already reviewed');
  if (!input.approve && !input.note?.trim()) {
    throw new ValidationError('Tell the person why, so they can fix it', { field: 'note' });
  }
  const now = ctx.clock.now();
  const reviewed = await ctx.repos.verifications.review(id, {
    status: input.approve ? 'approved' : 'rejected',
    reviewedBy: staff.staffId,
    note: input.note?.trim() || null,
    expiresAt: input.approve ? expiryFor(row.kind, now) : null,
    now,
  });
  await staffAudit(
    ctx,
    staff.staffId,
    `verification.${input.approve ? 'approve' : 'reject'}`,
    'user',
    row.userId,
    {
      kind: row.kind,
      verificationId: id,
    },
  );
  await ctx.notifier.notify(row.userId, {
    title: input.approve ? 'You are verified ✅' : 'Your check needs another try',
    body: input.approve
      ? 'Your new badge now shows on your Karma card.'
      : (input.note?.trim() ?? 'Open KREDIT to see what to fix.'),
    data: { type: 'verification', kind: row.kind },
  });
  return presentCheck(reviewed);
}

/**
 * A field agent saw a government ID (or a host's property) in person. Only that fact is stored:
 * never the ID number or a copy of the card.
 */
export async function recordInPersonCheck(
  ctx: AppContext,
  staff: StaffActor,
  userId: string,
  input: { kind: 'id_seen' | 'host_property'; note: string },
) {
  requirePermission(staff, 'verification.review');
  if (containsIdNumber(input.note)) {
    throw new ValidationError('Do not write ID numbers. Note only that you saw the ID and where.', {
      field: 'note',
    });
  }
  const user = await ctx.repos.users.findById(userId);
  if (!user || user.status === 'deleted') throw new NotFoundError('User', userId);
  const now = ctx.clock.now();
  const created = await ctx.repos.verifications.create({
    id: newId(),
    userId,
    kind: input.kind,
    status: 'approved',
    evidenceUrl: null,
    reference: null,
    note: input.note.trim(),
    reviewedBy: staff.staffId,
    reviewedAt: now,
    expiresAt: expiryFor(input.kind, now),
    createdAt: now,
  });
  await staffAudit(ctx, staff.staffId, `verification.${input.kind}`, 'user', userId, {
    note: input.note.trim(),
  });
  return presentCheck(created);
}
