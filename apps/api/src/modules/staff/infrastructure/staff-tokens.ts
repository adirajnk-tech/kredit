import { jwtVerify, SignJWT } from 'jose';
import { UnauthenticatedError } from '../../../shared/domain/errors.js';
import { hmacHex } from '../../../shared/security/crypto.js';
import type { StaffClaims, StaffTokenService } from '../application/ports.js';

/**
 * Admin portal tokens. Signed with a key derived separately from the app's token key and with a
 * different audience, so an app user's token can never be accepted by the admin API (or the reverse).
 */
export class JwtStaffTokenService implements StaffTokenService {
  private readonly key: Uint8Array;

  constructor(
    jwtSecret: string,
    private readonly issuer: string,
  ) {
    this.key = new TextEncoder().encode(hmacHex(jwtSecret, 'kredit-staff-token-key-v1'));
  }

  issue(claims: StaffClaims, ttlSeconds: number) {
    return new SignJWT({ sid: claims.sessionId })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(claims.staffId)
      .setIssuer(this.issuer)
      .setAudience('kredit-admin')
      .setIssuedAt()
      .setExpirationTime(`${ttlSeconds}s`)
      .sign(this.key);
  }

  async verify(token: string): Promise<StaffClaims> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: this.issuer,
        audience: 'kredit-admin',
        algorithms: ['HS256'],
      });
      if (!payload.sub || typeof payload.sid !== 'string') throw new Error('bad claims');
      return { staffId: payload.sub, sessionId: payload.sid };
    } catch {
      throw new UnauthenticatedError('Invalid or expired admin session');
    }
  }
}
