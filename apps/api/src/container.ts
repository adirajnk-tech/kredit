import type { AppContext } from './application/context.js';
import type { AppConfig } from './config/env.js';
import type { Db } from './infrastructure/database/client.js';
import { createRepositories, DrizzleUnitOfWork } from './infrastructure/database/repositories.js';
import {
  DevIdentityVerifier,
  FirebaseIdentityVerifier,
} from './modules/identity/infrastructure/identity-verifiers.js';
import { JwtAccessTokenService } from './modules/identity/infrastructure/jwt-access-tokens.js';
import type { Notifier } from './modules/notifications/application/ports.js';
import { ExpoPushNotifier, LogNotifier } from './modules/notifications/infrastructure/notifiers.js';
import type { FileStorage } from './modules/uploads/application/uploads.js';
import { DisabledStorage, SupabaseStorage } from './modules/uploads/infrastructure/storage.js';
import { type Clock, systemClock } from './shared/domain/clock.js';

/**
 * Composition root: the only place that knows which adapter implements which port.
 * Swap Firebase for another identity provider, or Postgres for another store, here.
 */
export interface ContextOverrides {
  clock?: Clock;
  notifier?: Notifier;
  storage?: FileStorage;
  logger?: { info(obj: object, msg?: string): void; warn(obj: object, msg?: string): void };
}

export function createContext(
  config: AppConfig,
  db: Db,
  overrides: ContextOverrides = {},
): AppContext {
  const clock = overrides.clock ?? systemClock;
  return {
    repos: createRepositories(db),
    uow: new DrizzleUnitOfWork(db),
    clock,
    identity: config.AUTH_DEV_LOGIN
      ? new DevIdentityVerifier()
      : new FirebaseIdentityVerifier(config.FIREBASE_PROJECT_ID!),
    notifier:
      overrides.notifier ??
      (config.PUSH_ENABLED
        ? new ExpoPushNotifier(db, config.EXPO_ACCESS_TOKEN, overrides.logger)
        : new LogNotifier(overrides.logger)),
    storage:
      overrides.storage ??
      (config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY
        ? new SupabaseStorage(
            config.SUPABASE_URL,
            config.SUPABASE_SERVICE_ROLE_KEY,
            config.STORAGE_BUCKET,
          )
        : new DisabledStorage()),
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
