import type { AppContext } from '../../../application/context.js';
import { ConflictError, NotFoundError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';
import type { StaffActor } from '../../staff/application/ports.js';
import { requirePermission } from '../../staff/application/staff-auth.js';
import { penalizeVouchers } from '../../verification/application/verification.js';
import type { Dispute, FlagStatus } from './ports.js';
import { userRisk } from './risk.js';

async function audit(
  ctx: AppContext,
  admin: StaffActor,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown>,
) {
  await ctx.repos.audit.record({
    id: newId(),
    actorId: null,
    staffId: admin.staffId,
    action,
    targetType,
    targetId,
    details,
    now: ctx.clock.now(),
  });
}

async function requireTarget(ctx: AppContext, userId: string) {
  const user = await ctx.repos.users.findById(userId);
  if (!user || user.status === 'deleted') throw new NotFoundError('User', userId);
  return user;
}

export async function setKarmaFrozen(
  ctx: AppContext,
  admin: StaffActor,
  userId: string,
  input: { frozen: boolean; reason: string },
) {
  requirePermission(admin, 'users.moderate');
  await requireTarget(ctx, userId);
  const user = await ctx.repos.users.update(userId, { karmaFrozen: input.frozen }, ctx.clock.now());
  await audit(ctx, admin, input.frozen ? 'karma.freeze' : 'karma.unfreeze', 'user', userId, {
    reason: input.reason,
  });
  return user;
}

export async function setUserStatus(
  ctx: AppContext,
  admin: StaffActor,
  userId: string,
  input: { status: 'active' | 'suspended'; reason: string },
) {
  requirePermission(admin, 'users.moderate');
  await requireTarget(ctx, userId);
  const now = ctx.clock.now();
  const user = await ctx.uow.run(async (repos) => {
    const updated = await repos.users.update(userId, { status: input.status }, now);
    if (input.status === 'suspended') {
      await repos.sessions.revokeAllForUser(userId, now);
      await penalizeVouchers(repos, userId, now);
    }
    return updated;
  });
  await audit(ctx, admin, `user.${input.status}`, 'user', userId, { reason: input.reason });
  return user;
}

/** App roles staff may hand out. Admin rights are never an app role: they live in the admin portal. */
export async function setLeaderRole(
  ctx: AppContext,
  admin: StaffActor,
  userId: string,
  leader: boolean,
) {
  requirePermission(admin, 'users.grant_leader');
  const target = await requireTarget(ctx, userId);
  const now = ctx.clock.now();
  const user = leader
    ? await ctx.repos.users.addRole(userId, 'leader', now)
    : await ctx.repos.users.update(
        userId,
        { roles: target.roles.filter((r) => r !== 'leader') },
        now,
      );
  await audit(ctx, admin, leader ? 'user.grant_leader' : 'user.revoke_leader', 'user', userId, {});
  return user;
}

export async function adjustKarma(
  ctx: AppContext,
  admin: StaffActor,
  userId: string,
  input: { points: number; reason: string },
) {
  requirePermission(admin, 'karma.adjust');
  await requireTarget(ctx, userId);
  const now = ctx.clock.now();
  const id = newId();
  await ctx.repos.karma.append({
    id,
    userId,
    source: 'admin_adjustment',
    sourceId: null,
    points: input.points,
    weights: { staffId: admin.staffId },
    reason: input.reason,
    createdAt: now,
  });
  await audit(ctx, admin, 'karma.adjust', 'user', userId, {
    points: input.points,
    reason: input.reason,
    eventId: id,
  });
}

export const listFlags = (ctx: AppContext, status: FlagStatus, limit = 50) =>
  ctx.repos.flags.listByStatus(status, Math.min(limit, 200));

export async function reviewFlag(
  ctx: AppContext,
  admin: StaffActor,
  flagId: string,
  status: Exclude<FlagStatus, 'open'>,
) {
  requirePermission(admin, 'flags.review');
  const flag = await ctx.repos.flags.findById(flagId);
  if (!flag) throw new NotFoundError('Flag', flagId);
  if (flag.status !== 'open') throw new ConflictError('This flag was already reviewed');
  const reviewed = await ctx.repos.flags.review(flagId, status, admin.staffId, ctx.clock.now());
  await audit(ctx, admin, `flag.${status}`, 'flag', flagId, {
    rule: flag.rule,
    userId: flag.userId,
  });
  return reviewed;
}

export const listDisputes = (ctx: AppContext, status: Dispute['status'], limit = 50) =>
  ctx.repos.disputes.listByStatus(status, Math.min(limit, 200));

export async function getUserRisk(ctx: AppContext, userId: string) {
  const user = await requireTarget(ctx, userId);
  const [risk, flags] = await Promise.all([
    userRisk(ctx.repos, userId),
    ctx.repos.flags.listForUser(userId, 100),
  ]);
  return { userId, karmaFrozen: user.karmaFrozen, status: user.status, ...risk, flags };
}
