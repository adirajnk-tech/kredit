import type { Role } from '../../../shared/domain/types.js';

/** An identity proven by an external provider (Firebase phone OTP or Google sign-in). */
export interface VerifiedIdentity {
  subject: string;
  phoneE164: string | null;
  email: string | null;
  name: string | null;
  provider: 'firebase' | 'dev';
}

export interface AuthHandoff {
  id: string;
  codeHash: string;
  /** base64url(SHA-256(verifier)) */
  codeChallenge: string;
  identityEnc: string;
  expiresAt: Date;
}

export interface AuthHandoffRepository {
  /** Also clears expired handoffs. */
  create(h: AuthHandoff, now: Date): Promise<void>;
  /** Returns and deletes the handoff, so a code works once. */
  take(codeHash: string): Promise<AuthHandoff | null>;
}

export interface IdentityVerifier {
  verify(idToken: string): Promise<VerifiedIdentity>;
}

export interface AccessClaims {
  userId: string;
  roles: Role[];
}

export interface AccessTokenService {
  issue(claims: AccessClaims): Promise<{ token: string; expiresInSeconds: number }>;
  verify(token: string): Promise<AccessClaims>;
}

export interface Session {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
}

export interface SessionRepository {
  create(
    session: Omit<Session, 'rotatedAt' | 'revokedAt'> & { userAgent: string | null },
  ): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<Session | null>;
  markRotated(id: string, now: Date): Promise<boolean>;
  revokeFamily(familyId: string, now: Date): Promise<void>;
  revokeAllForUser(userId: string, now: Date): Promise<void>;
}
