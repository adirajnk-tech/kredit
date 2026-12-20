import type { AppContext } from '../../../application/context.js';
import type { Repositories } from '../../../application/repositories.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { UnauthenticatedError } from '../../../shared/domain/errors.js';
import { hmacHex, newId, randomToken, sha256Hex } from '../../../shared/security/crypto.js';
import { assertActive, type User } from '../../users/domain/user.js';
import type { VerifiedIdentity } from './ports.js';

export interface DeviceInfo {
  fingerprint: string;
  platform?: string | null;
  pushToken?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: User;
  isNewUser: boolean;
}

/** Peppered hash of a phone number. Same function for users and for uploaded contacts. */
export const phoneHash = (pepper: string, phoneE164: string) =>
  hmacHex(pepper, `phone:${phoneE164}`);

/**
 * Exchanges a provider ID token (Firebase phone OTP or Google) for KREDIT tokens.
 * Creates the account on first sign-in.
 */
export async function signIn(
  ctx: AppContext,
  input: { idToken: string; device?: DeviceInfo; userAgent?: string | null },
): Promise<AuthTokens> {
  const identity = await ctx.identity.verify(input.idToken);
  const now = ctx.clock.now();

  const { user, isNewUser } = await ctx.uow.run(async (repos) => {
    const found = await findOrCreateUser(ctx, repos, identity);
    if (input.device?.fingerprint) {
      await repos.devices.touch({
        id: newId(),
        userId: found.user.id,
        fingerprintHash: sha256Hex(`device:${input.device.fingerprint}`),
        platform: input.device.platform ?? null,
        pushToken: input.device.pushToken ?? null,
        now,
      });
    }
    return found;
  });
  assertActive(user);
  return {
    ...(await issueTokens(ctx, ctx.repos, user, newId(), input.userAgent ?? null)),
    isNewUser,
  };
}

async function findOrCreateUser(ctx: AppContext, repos: Repositories, identity: VerifiedIdentity) {
  const now = ctx.clock.now();
  const existing = await repos.users.findByAuthSubject(identity.subject);
  if (existing) {
    // Keep contact details in sync with the provider (for example a newly verified phone).
    if (identity.phoneE164 && identity.phoneE164 !== existing.phoneE164) {
      const user = await repos.users.update(
        existing.id,
        {
          phoneE164: identity.phoneE164,
          phoneHash: phoneHash(ctx.settings.hashPepper, identity.phoneE164),
        },
        now,
      );
      return { user, isNewUser: false };
    }
    return { user: existing, isNewUser: false };
  }
  const user = await repos.users.create({
    id: newId(),
    authSubject: identity.subject,
    phoneE164: identity.phoneE164,
    phoneHash: identity.phoneE164 ? phoneHash(ctx.settings.hashPepper, identity.phoneE164) : null,
    email: identity.email,
    displayName: identity.name,
    createdAt: now,
  });
  return { user, isNewUser: true };
}

async function issueTokens(
  ctx: AppContext,
  repos: Repositories,
  user: User,
  familyId: string,
  userAgent: string | null,
) {
  const access = await ctx.tokens.issue({ userId: user.id, roles: user.roles });
  // Activity resets the one-year inactivity clock (and any pending erasure notice).
  await repos.users.update(
    user.id,
    { lastActiveAt: ctx.clock.now(), inactivityWarnedAt: null },
    ctx.clock.now(),
  );
  const refreshToken = randomToken();
  const refreshTokenExpiresAt = new Date(
    ctx.clock.now().getTime() + ctx.settings.refreshTokenTtlDays * DAY_MS,
  );
  await repos.sessions.create({
    id: newId(),
    userId: user.id,
    familyId,
    tokenHash: sha256Hex(refreshToken),
    expiresAt: refreshTokenExpiresAt,
    userAgent,
  });
  return {
    accessToken: access.token,
    accessTokenExpiresIn: access.expiresInSeconds,
    refreshToken,
    refreshTokenExpiresAt,
    user,
  };
}

/**
 * Rotates a refresh token. Presenting an already-rotated token means it was copied:
 * the whole session family is revoked and the caller must sign in again.
 */
export async function refreshSession(
  ctx: AppContext,
  input: { refreshToken: string; userAgent?: string | null },
): Promise<Omit<AuthTokens, 'isNewUser'>> {
  const now = ctx.clock.now();
  const session = await ctx.repos.sessions.findByTokenHash(sha256Hex(input.refreshToken));
  if (!session || session.revokedAt || session.expiresAt <= now) {
    throw new UnauthenticatedError('Session expired, please sign in again');
  }
  // Reuse detection runs outside the transaction so the revocation is kept when we throw.
  if (session.rotatedAt || !(await ctx.repos.sessions.markRotated(session.id, now))) {
    await ctx.repos.sessions.revokeFamily(session.familyId, now);
    throw new UnauthenticatedError('Session was reused, please sign in again');
  }
  const user = await ctx.repos.users.findById(session.userId);
  if (user?.status !== 'active') throw new UnauthenticatedError('Account is not active');
  return issueTokens(ctx, ctx.repos, user, session.familyId, input.userAgent ?? null);
}

export async function signOut(
  ctx: AppContext,
  input: { refreshToken: string; everywhere?: boolean; userId: string },
): Promise<void> {
  const now = ctx.clock.now();
  if (input.everywhere) {
    await ctx.repos.sessions.revokeAllForUser(input.userId, now);
    return;
  }
  const session = await ctx.repos.sessions.findByTokenHash(sha256Hex(input.refreshToken));
  if (session && session.userId === input.userId) {
    await ctx.repos.sessions.revokeFamily(session.familyId, now);
  }
}
