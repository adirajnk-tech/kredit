import type { AppContext } from '../../../application/context.js';
import { NotFoundError } from '../../../shared/domain/errors.js';
import { maskEmail, maskPhone, maskUpi } from '../../../shared/domain/mask.js';
import { getKarmaSummary, getWorkPassport } from '../../karma/application/karma.js';
import { userRisk } from '../../trust-safety/application/risk.js';
import type { StaffActor, UserSearchRow } from './ports.js';
import { requirePermission, staffAudit } from './staff-auth.js';

export async function getDashboard(ctx: AppContext, actor: StaffActor) {
  requirePermission(actor, 'dashboard.read');
  return ctx.repos.opsQueries.dashboard(ctx.clock.now());
}

const presentRow = (row: UserSearchRow) => ({
  id: row.id,
  displayName: row.displayName,
  phone: maskPhone(row.phoneE164),
  email: maskEmail(row.email),
  area: row.area,
  roles: row.roles,
  status: row.status,
  karmaFrozen: row.karmaFrozen,
  createdAt: row.createdAt,
});

export async function searchUsers(ctx: AppContext, actor: StaffActor, query: string, limit = 25) {
  requirePermission(actor, 'users.read');
  const q = query.trim();
  const rows = q
    ? await ctx.repos.opsQueries.searchUsers(q, Math.min(limit, 100))
    : await ctx.repos.opsQueries.recentUsers(Math.min(limit, 100));
  return rows.map(presentRow);
}

/** Everything ops needs about one person, with phone, email and UPI ID masked. */
export async function getUserDetail(ctx: AppContext, actor: StaffActor, userId: string) {
  requirePermission(actor, 'users.read');
  const user = await ctx.repos.users.findById(userId);
  if (!user) throw new NotFoundError('User', userId);
  const deleted = user.status === 'deleted';
  const [profile, risk, flags, tasks, consents, karma, passport] = await Promise.all([
    ctx.repos.workerProfiles.findByUserId(userId),
    userRisk(ctx.repos, userId),
    ctx.repos.flags.listForUser(userId, 50),
    ctx.repos.opsQueries.tasksForUser(userId, 50),
    ctx.repos.consents.latest(userId),
    deleted ? null : getKarmaSummary(ctx, userId),
    deleted ? null : getWorkPassport(ctx, userId),
  ]);
  return {
    user: {
      id: user.id,
      displayName: user.displayName,
      phone: maskPhone(user.phoneE164),
      email: maskEmail(user.email),
      language: user.language,
      area: user.area,
      roles: user.roles,
      status: user.status,
      karmaFrozen: user.karmaFrozen,
      createdAt: user.createdAt,
      deletedAt: user.deletedAt,
    },
    worker: profile
      ? {
          headline: profile.headline,
          skills: profile.skills,
          radiusKm: profile.radiusKm,
          isAvailable: profile.isAvailable,
          upiVpa: maskUpi(profile.upiVpa),
          yearsExperience: profile.yearsExperience,
        }
      : null,
    karma: karma
      ? {
          score: karma.score,
          band: karma.band,
          frozen: karma.frozen,
          events: karma.events.slice(0, 30),
        }
      : null,
    passport,
    risk: { ...risk, flags },
    tasks,
    consents,
  };
}

export type UnmaskField = 'phone' | 'email' | 'upi';

/** Shows one personal field in full. Always logged with the reason, and visible in the audit log. */
export async function unmaskUserField(
  ctx: AppContext,
  actor: StaffActor,
  userId: string,
  input: { field: UnmaskField; reason: string },
) {
  requirePermission(actor, 'users.unmask');
  const user = await ctx.repos.users.findById(userId);
  if (!user || user.status === 'deleted') throw new NotFoundError('User', userId);
  let value: string | null = null;
  if (input.field === 'phone') value = user.phoneE164;
  else if (input.field === 'email') value = user.email;
  else value = (await ctx.repos.workerProfiles.findByUserId(userId))?.upiVpa ?? null;
  await staffAudit(ctx, actor.staffId, 'user.unmask', 'user', userId, {
    field: input.field,
    reason: input.reason,
  });
  return { field: input.field, value };
}

export async function getAuditLog(
  ctx: AppContext,
  actor: StaffActor,
  filter: { targetId?: string; limit: number; before?: Date },
) {
  requirePermission(actor, 'audit.read');
  return ctx.repos.opsQueries.auditLog({ ...filter, limit: Math.min(filter.limit, 200) });
}
