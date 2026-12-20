import { createHash } from 'node:crypto';
import type { AppContext } from '../../../application/context.js';
import type { Repositories } from '../../../application/repositories.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { UnauthenticatedError, ValidationError } from '../../../shared/domain/errors.js';
import {
  hmacHex,
  newId,
  randomToken,
  safeEqual,
  sha256Hex,
} from '../../../shared/security/crypto.js';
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
  return signInVerified(ctx, identity, input);
}

/** Creates or finds the account for an already-verified identity and opens a session. */
async function signInVerified(
  ctx: AppContext,
  identity: VerifiedIdentity,
  input: { device?: DeviceInfo; userAgent?: string | null },
): Promise<AuthTokens> {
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

/** How long a website-to-app sign-in code stays valid. */
export const HANDOFF_TTL_MS = 2 * 60 * 1000;

const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

/**
 * Step 1 of signing in to the Android app through the website. The browser proves the phone
 * number (or Google account) with Firebase and sends the ID token with the app's PKCE
 * challenge. The response is a one-time code that is useless without the app's verifier, so
 * a link intercepted by another app cannot be turned into a session.
 */
export async function startHandoff(
  ctx: AppContext,
  input: { idToken: string; codeChallenge: string },
) {
  const identity = await ctx.identity.verify(input.idToken);
  const now = ctx.clock.now();
  const code = randomToken(24);
  await ctx.repos.authHandoffs.create(
    {
      id: newId(),
      codeHash: sha256Hex(`handoff:${code}`),
      codeChallenge: input.codeChallenge,
      identityEnc: ctx.cipher.encrypt(JSON.stringify(identity)),
      expiresAt: new Date(now.getTime() + HANDOFF_TTL_MS),
    },
    now,
  );
  return { code, expiresInSeconds: HANDOFF_TTL_MS / 1000 };
}

/** Step 2: the app redeems the code with its verifier and gets normal KREDIT tokens. */
export async function redeemHandoff(
  ctx: AppContext,
  input: { code: string; codeVerifier: string; device?: DeviceInfo; userAgent?: string | null },
): Promise<AuthTokens> {
  const handoff = await ctx.repos.authHandoffs.take(sha256Hex(`handoff:${input.code}`));
  if (!handoff || handoff.expiresAt.getTime() <= ctx.clock.now().getTime()) {
    throw new UnauthenticatedError('This sign-in link has expired. Please try again.');
  }
  if (!safeEqual(challengeOf(input.codeVerifier), handoff.codeChallenge)) {
    throw new ValidationError('This sign-in link was not started on this phone', {
      field: 'codeVerifier',
    });
  }
  const identity = JSON.parse(ctx.cipher.decrypt(handoff.identityEnc)) as VerifiedIdentity;
  return signInVerified(ctx, identity, input);
}
