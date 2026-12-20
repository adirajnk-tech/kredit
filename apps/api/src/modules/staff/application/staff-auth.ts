import type { AppContext } from '../../../application/context.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { newId, randomToken, sha256Hex } from '../../../shared/security/crypto.js';
import {
  hashPassword,
  passwordProblem,
  verifyPassword,
} from '../../../shared/security/password.js';
import { can, type Permission, permissionsOf, type StaffRole } from '../domain/permissions.js';
import { newTotpSecret, otpauthUri, verifyTotp } from '../domain/totp.js';
import type { StaffAccount, StaffActor } from './ports.js';

export const INVITE_TTL_HOURS = 24;
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function staffAudit(
  ctx: AppContext,
  staffId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown> = {},
) {
  await ctx.repos.audit.record({
    id: newId(),
    actorId: null,
    staffId,
    action,
    targetType,
    targetId,
    details,
    now: ctx.clock.now(),
  });
}

export const presentStaff = (account: StaffAccount) => ({
  id: account.id,
  email: account.email,
  name: account.name,
  role: account.role,
  status: account.status,
  permissions: permissionsOf(account.role),
  lastLoginAt: account.lastLoginAt,
  createdAt: account.createdAt,
});

export function requirePermission(actor: StaffActor, permission: Permission) {
  if (!can(actor.role, permission)) {
    throw new ForbiddenError(`Your role (${actor.role}) cannot do this`);
  }
}

/**
 * Creates a one-time invite link. With no inviter this is the command-line bootstrap, which may
 * only create an owner. There is deliberately no HTTP route that works without a signed-in owner.
 */
export async function createInvite(
  ctx: AppContext,
  inviter: StaffActor | null,
  input: { email: string; role: StaffRole; via?: 'command_line' | 'startup' },
) {
  if (inviter) requirePermission(inviter, 'team.manage');
  else if (input.role !== 'owner') throw new ForbiddenError('The first account must be an owner');
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ValidationError('Enter a valid email');
  const existing = await ctx.repos.staff.findByEmail(email);
  if (existing?.status === 'active') throw new ConflictError('This person already has an account');

  const now = ctx.clock.now();
  const token = randomToken(32);
  const expiresAt = new Date(now.getTime() + INVITE_TTL_HOURS * 3_600_000);
  await ctx.repos.staffInvites.revokeOpenFor(email, now);
  const invite = await ctx.repos.staffInvites.create({
    id: newId(),
    email,
    role: input.role,
    tokenHash: sha256Hex(token),
    totpSecretEnc: ctx.cipher.encrypt(newTotpSecret()),
    invitedBy: inviter?.staffId ?? null,
    expiresAt,
    createdAt: now,
  });
  await staffAudit(ctx, inviter?.staffId ?? null, 'staff.invite', 'staff_invite', invite.id, {
    email,
    role: input.role,
    via: inviter ? 'portal' : (input.via ?? 'command_line'),
  });
  return {
    id: invite.id,
    email,
    role: input.role,
    expiresAt,
    url: `${ctx.staff.portalUrl.replace(/\/$/, '')}/#/invite/${token}`,
    token,
  };
}

async function openInvite(ctx: AppContext, token: string) {
  const invite = await ctx.repos.staffInvites.findByTokenHash(sha256Hex(token));
  const now = ctx.clock.now();
  if (!invite || invite.usedAt || invite.revokedAt || invite.expiresAt <= now) {
    throw new NotFoundError('Invite');
  }
  return invite;
}

/** What the invite page shows: who it is for, and the 2FA secret to add to an authenticator app. */
export async function getInvite(ctx: AppContext, token: string) {
  const invite = await openInvite(ctx, token);
  const secret = ctx.cipher.decrypt(invite.totpSecretEnc);
  return {
    email: invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt,
    totpSecret: secret,
    otpauthUri: otpauthUri(secret, invite.email),
  };
}

export async function acceptInvite(
  ctx: AppContext,
  input: { token: string; name: string; password: string; totpCode: string },
  client: { userAgent: string | null; ip: string | null },
) {
  const invite = await openInvite(ctx, input.token);
  const problem = passwordProblem(input.password, invite.email);
  if (problem) throw new ValidationError(problem, { field: 'password' });
  const secret = ctx.cipher.decrypt(invite.totpSecretEnc);
  const now = ctx.clock.now();
  const counter = verifyTotp(secret, input.totpCode.trim(), now, null);
  if (counter === null) {
    throw new ValidationError('That 6-digit code is not right. Check the time on your phone.', {
      field: 'totpCode',
    });
  }
  const passwordHash = await hashPassword(input.password);

  const account = await ctx.uow.run(async (repos) => {
    if (!(await repos.staffInvites.markUsed(invite.id, now))) throw new NotFoundError('Invite');
    const existing = await repos.staff.findByEmail(invite.email);
    if (existing) {
      // A disabled member being re-invited: reset their credentials and role.
      return repos.staff.update(
        existing.id,
        {
          name: input.name.trim(),
          role: invite.role,
          passwordHash,
          totpSecretEnc: invite.totpSecretEnc,
          totpLastCounter: counter,
          status: 'active',
          failedLogins: 0,
          lockedUntil: null,
        },
        now,
      );
    }
    const created = await repos.staff.create({
      id: newId(),
      email: invite.email,
      name: input.name.trim(),
      role: invite.role,
      passwordHash,
      totpSecretEnc: invite.totpSecretEnc,
      invitedBy: invite.invitedBy,
      createdAt: now,
    });
    return repos.staff.update(created.id, { totpLastCounter: counter }, now);
  });
  await staffAudit(ctx, account.id, 'staff.accept_invite', 'staff', account.id, {
    role: account.role,
  });
  return startSession(ctx, account, client);
}

async function startSession(
  ctx: AppContext,
  account: StaffAccount,
  client: { userAgent: string | null; ip: string | null },
) {
  const now = ctx.clock.now();
  const sessionId = newId();
  const expiresAt = new Date(now.getTime() + ctx.staff.sessionTtlSeconds * 1000);
  await ctx.repos.staffSessions.create({
    id: sessionId,
    staffId: account.id,
    userAgent: client.userAgent?.slice(0, 300) ?? null,
    ip: client.ip,
    expiresAt,
    now,
  });
  const token = await ctx.staff.tokens.issue(
    { staffId: account.id, sessionId },
    ctx.staff.sessionTtlSeconds,
  );
  return { token, expiresAt, staff: presentStaff(account) };
}

const WRONG_LOGIN = 'Email, password or code is wrong';

/** Email + password + authenticator code. Five wrong tries lock the account for 15 minutes. */
export async function staffLogin(
  ctx: AppContext,
  input: { email: string; password: string; totpCode: string },
  client: { userAgent: string | null; ip: string | null },
) {
  const now = ctx.clock.now();
  const account = await ctx.repos.staff.findByEmail(normalizeEmail(input.email));
  if (account?.status !== 'active') {
    // Spend the same time as a real check so response time does not reveal which emails exist.
    await verifyPassword(input.password, DUMMY_HASH);
    throw new UnauthenticatedError(WRONG_LOGIN);
  }
  if (account.lockedUntil && account.lockedUntil > now) {
    throw new RateLimitedError(
      `Too many wrong tries. Try again after ${account.lockedUntil.toISOString()}`,
    );
  }
  const passwordOk = await verifyPassword(input.password, account.passwordHash);
  const counter = passwordOk
    ? verifyTotp(
        ctx.cipher.decrypt(account.totpSecretEnc),
        input.totpCode.trim(),
        now,
        account.totpLastCounter,
      )
    : null;
  if (!passwordOk || counter === null) {
    const failed = account.failedLogins + 1;
    const locked = failed >= MAX_FAILED_LOGINS;
    await ctx.repos.staff.update(
      account.id,
      {
        failedLogins: locked ? 0 : failed,
        lockedUntil: locked ? new Date(now.getTime() + LOCKOUT_MINUTES * 60_000) : null,
      },
      now,
    );
    await staffAudit(
      ctx,
      null,
      locked ? 'staff.locked' : 'staff.login_failed',
      'staff',
      account.id,
      {
        ip: client.ip,
      },
    );
    throw new UnauthenticatedError(WRONG_LOGIN);
  }
  const updated = await ctx.repos.staff.update(
    account.id,
    { failedLogins: 0, lockedUntil: null, lastLoginAt: now, totpLastCounter: counter },
    now,
  );
  await staffAudit(ctx, account.id, 'staff.login', 'staff', account.id, { ip: client.ip });
  return startSession(ctx, updated, client);
}

// scrypt hash of a random string, used only to equalise timing for unknown emails.
const DUMMY_HASH =
  'scrypt$131072$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

/** Resolves a bearer token to a staff actor. Checks the session row so sign-out is immediate. */
export async function authenticateStaff(ctx: AppContext, token: string): Promise<StaffActor> {
  const claims = await ctx.staff.tokens.verify(token);
  const now = ctx.clock.now();
  const [session, account] = await Promise.all([
    ctx.repos.staffSessions.findById(claims.sessionId),
    ctx.repos.staff.findById(claims.staffId),
  ]);
  if (
    !session ||
    session.staffId !== claims.staffId ||
    session.revokedAt ||
    session.expiresAt <= now ||
    !account ||
    account.status !== 'active'
  ) {
    throw new UnauthenticatedError('Your admin session has ended. Sign in again.');
  }
  return {
    staffId: account.id,
    sessionId: session.id,
    role: account.role,
    email: account.email,
    name: account.name,
  };
}

export async function staffLogout(ctx: AppContext, actor: StaffActor) {
  await ctx.repos.staffSessions.revoke(actor.sessionId, ctx.clock.now());
}

export async function getStaffMe(ctx: AppContext, actor: StaffActor) {
  const account = await ctx.repos.staff.findById(actor.staffId);
  if (!account) throw new UnauthenticatedError();
  return presentStaff(account);
}

/**
 * First-owner set-up without a terminal: when ADMIN_BOOTSTRAP_EMAIL is set and the portal has
 * no owner yet, each server start writes a fresh one-time owner invite link to the server log
 * (private to whoever runs the server). Earlier links stop working. Once an owner exists this
 * does nothing, and the variable can be removed.
 */
export async function bootstrapFirstOwner(ctx: AppContext, email: string) {
  if ((await ctx.repos.staff.countActiveOwners()) > 0) return null;
  return createInvite(ctx, null, { email, role: 'owner', via: 'startup' });
}
