import type { AppContext } from './application/context.js';
import type { AppConfig } from './config/env.js';
import type { Db } from './infrastructure/database/client.js';
import { createRepositories, DrizzleUnitOfWork } from './infrastructure/database/repositories.js';
import {
  DevIdentityVerifier,
  FirebaseIdentityVerifier,
} from './modules/identity/infrastructure/identity-verifiers.js';
import { JwtAccessTokenService } from './modules/identity/infrastructure/jwt-access-tokens.js';
import { type Clock, systemClock } from './shared/domain/clock.js';

/**
 * Composition root: the only place that knows which adapter implements which port.
 * Swap Firebase for another identity provider, or Postgres for another store, here.
 */
export function createContext(config: AppConfig, db: Db, clock: Clock = systemClock): AppContext {
  return {
    repos: createRepositories(db),
    uow: new DrizzleUnitOfWork(db),
    clock,
    identity: config.AUTH_DEV_LOGIN
      ? new DevIdentityVerifier()
      : new FirebaseIdentityVerifier(config.FIREBASE_PROJECT_ID!),
    tokens: new JwtAccessTokenService(
      config.JWT_SECRET,
      config.JWT_ISSUER,
      config.ACCESS_TOKEN_TTL_SECONDS,
    ),
    settings: {
      hashPepper: config.HASH_PEPPER,
      refreshTokenTtlDays: config.REFRESH_TOKEN_TTL_DAYS,
      publicBaseUrl: config.PUBLIC_BASE_URL,
    },
  };
}
