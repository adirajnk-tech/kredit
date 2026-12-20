import { createRemoteJWKSet, jwtVerify } from 'jose';
import { UnauthenticatedError } from '../../../shared/domain/errors.js';
import { normalizeIndianMobile } from '../../../shared/domain/phone.js';
import type { IdentityVerifier, VerifiedIdentity } from '../application/ports.js';

const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
);

/**
 * Verifies Firebase Auth ID tokens (phone OTP and Google sign-in) without the Admin SDK.
 * Rules from https://firebase.google.com/docs/auth/admin/verify-id-tokens
 */
export class FirebaseIdentityVerifier implements IdentityVerifier {
  private readonly jwks = createRemoteJWKSet(FIREBASE_JWKS_URL);

  constructor(private readonly projectId: string) {}

  async verify(idToken: string): Promise<VerifiedIdentity> {
    try {
      const { payload } = await jwtVerify(idToken, this.jwks, {
        issuer: `https://securetoken.google.com/${this.projectId}`,
        audience: this.projectId,
        algorithms: ['RS256'],
      });
      if (!payload.sub) throw new Error('missing subject');
      const phone = typeof payload.phone_number === 'string' ? payload.phone_number : null;
      const email =
        typeof payload.email === 'string' && payload.email_verified === true ? payload.email : null;
      return {
        subject: `firebase:${payload.sub}`,
        phoneE164: phone ? normalizeIndianMobile(phone) : null,
        email: email?.toLowerCase() ?? null,
        name: typeof payload.name === 'string' ? payload.name : null,
        provider: 'firebase',
      };
    } catch {
      throw new UnauthenticatedError('Could not verify sign-in, please try again');
    }
  }
}

/**
 * Local development and tests only: accepts `dev:+919876543210` or `dev:email@example.com`.
 * Config validation refuses to enable it in production.
 */
export class DevIdentityVerifier implements IdentityVerifier {
  async verify(idToken: string): Promise<VerifiedIdentity> {
    if (!idToken.startsWith('dev:')) throw new UnauthenticatedError('Invalid dev token');
    const value = idToken.slice(4);
    if (value.includes('@')) {
      return {
        subject: `dev:${value}`,
        phoneE164: null,
        email: value.toLowerCase(),
        name: null,
        provider: 'dev',
      };
    }
    const phone = normalizeIndianMobile(value);
    if (!phone) throw new UnauthenticatedError('Invalid dev phone number');
    return { subject: `dev:${phone}`, phoneE164: phone, email: null, name: null, provider: 'dev' };
  }
}
