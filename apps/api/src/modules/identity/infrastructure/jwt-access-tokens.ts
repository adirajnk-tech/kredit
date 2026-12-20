import { jwtVerify, SignJWT } from 'jose';
import { UnauthenticatedError } from '../../../shared/domain/errors.js';
import type { Role } from '../../../shared/domain/types.js';
import type { AccessClaims, AccessTokenService } from '../application/ports.js';

/** Short-lived HS256 access tokens. Roles are embedded so routes can authorise without a DB hit. */
export class JwtAccessTokenService implements AccessTokenService {
  private readonly key: Uint8Array;

  constructor(
    secret: string,
    private readonly issuer: string,
    private readonly ttlSeconds: number,
  ) {
    this.key = new TextEncoder().encode(secret);
  }

  async issue(claims: AccessClaims) {
    const token = await new SignJWT({ roles: claims.roles })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(claims.userId)
      .setIssuer(this.issuer)
      .setAudience('kredit-app')
      .setIssuedAt()
      .setExpirationTime(`${this.ttlSeconds}s`)
      .sign(this.key);
    return { token, expiresInSeconds: this.ttlSeconds };
  }

  async verify(token: string): Promise<AccessClaims> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: this.issuer,
        audience: 'kredit-app',
        algorithms: ['HS256'],
      });
      if (!payload.sub) throw new Error('missing subject');
      return { userId: payload.sub, roles: (payload.roles as Role[] | undefined) ?? [] };
    } catch {
      throw new UnauthenticatedError('Invalid or expired access token');
    }
  }
}
