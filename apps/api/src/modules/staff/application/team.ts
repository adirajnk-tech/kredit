import type { AppContext } from '../../../application/context.js';
import { BusinessRuleError, NotFoundError } from '../../../shared/domain/errors.js';
import type { StaffRole } from '../domain/permissions.js';
import type { StaffActor } from './ports.js';
import { presentStaff, requirePermission, staffAudit } from './staff-auth.js';

export async function listTeam(ctx: AppContext, actor: StaffActor) {
  requirePermission(actor, 'team.manage');
  const [members, invites] = await Promise.all([
    ctx.repos.staff.list(),
    ctx.repos.staffInvites.listOpen(ctx.clock.now()),
  ]);
  return {
    members: members.map(presentStaff),
    invites: invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      expiresAt: i.expiresAt,
      createdAt: i.createdAt,
    })),
  };
}

async function loadMember(ctx: AppContext, staffId: string) {
  const member = await ctx.repos.staff.findById(staffId);
  if (!member) throw new NotFoundError('Team member', staffId);
  return member;
}

async function assertNotLastOwner(ctx: AppContext, member: { role: StaffRole; status: string }) {
  if (
    member.role === 'owner' &&
    member.status === 'active' &&
    (await ctx.repos.staff.countActiveOwners()) <= 1
  ) {
    throw new BusinessRuleError('last_owner', 'KREDIT must always keep at least one active owner');
  }
}

export async function changeStaffRole(
  ctx: AppContext,
  actor: StaffActor,
  staffId: string,
  role: StaffRole,
) {
  requirePermission(actor, 'team.manage');
  const member = await loadMember(ctx, staffId);
  if (member.role === role) return presentStaff(member);
  if (role !== 'owner') await assertNotLastOwner(ctx, member);
  const now = ctx.clock.now();
  const updated = await ctx.repos.staff.update(staffId, { role }, now);
  // A role change takes effect at once: existing sessions end.
  await ctx.repos.staffSessions.revokeAllFor(staffId, now);
  await staffAudit(ctx, actor.staffId, 'staff.change_role', 'staff', staffId, {
    from: member.role,
    to: role,
  });
  return presentStaff(updated);
}

export async function setStaffStatus(
  ctx: AppContext,
  actor: StaffActor,
  staffId: string,
  input: { status: 'active' | 'disabled'; reason: string },
) {
  requirePermission(actor, 'team.manage');
  if (staffId === actor.staffId && input.status === 'disabled') {
    throw new BusinessRuleError('self_disable', 'You cannot disable your own account');
  }
  const member = await loadMember(ctx, staffId);
  if (input.status === 'disabled') await assertNotLastOwner(ctx, member);
  const now = ctx.clock.now();
  const updated = await ctx.repos.staff.update(staffId, { status: input.status }, now);
  if (input.status === 'disabled') await ctx.repos.staffSessions.revokeAllFor(staffId, now);
  await staffAudit(
    ctx,
    actor.staffId,
    `staff.${input.status === 'disabled' ? 'disable' : 'enable'}`,
    'staff',
    staffId,
    {
      reason: input.reason,
    },
  );
  return presentStaff(updated);
}

export async function revokeInvite(ctx: AppContext, actor: StaffActor, inviteId: string) {
  requirePermission(actor, 'team.manage');
  const invite = await ctx.repos.staffInvites.findById(inviteId);
  if (!invite) throw new NotFoundError('Invite', inviteId);
  await ctx.repos.staffInvites.revoke(inviteId, ctx.clock.now());
  await staffAudit(ctx, actor.staffId, 'staff.revoke_invite', 'staff_invite', inviteId, {
    email: invite.email,
  });
}
