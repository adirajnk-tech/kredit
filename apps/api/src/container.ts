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
import {
  ExpoPushNotifier,
  FanOutNotifier,
  LogNotifier,
  WhatsAppCloudNotifier,
} from './modules/notifications/infrastructure/notifiers.js';
import { JwtStaffTokenService } from './modules/staff/infrastructure/staff-tokens.js';
import type { FileStorage } from './modules/uploads/application/uploads.js';
import { DisabledStorage, SupabaseStorage } from './modules/uploads/infrastructure/storage.js';
import { type Clock, systemClock } from './shared/domain/clock.js';
import { FieldCipher } from './shared/security/field-crypto.js';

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
    notifier: overrides.notifier ?? createNotifier(config, db, overrides.logger),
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
    cipher: new FieldCipher(dataEncryptionKey(config)),
    staff: {
      tokens: new JwtStaffTokenService(config.JWT_SECRET, config.JWT_ISSUER),
      sessionTtlSeconds: config.STAFF_SESSION_HOURS * 3600,
      portalUrl: config.ADMIN_PORTAL_URL,
    },
    settings: {
      hashPepper: config.HASH_PEPPER,
      refreshTokenTtlDays: config.REFRESH_TOKEN_TTL_DAYS,
      publicBaseUrl: config.PUBLIC_BASE_URL,
    },
  };
}

/**
 * Key for encrypted columns. Production must set DATA_ENCRYPTION_KEY (checked at startup);
 * development falls back to a key derived from JWT_SECRET so local setup needs no extra step.
 */
function dataEncryptionKey(config: AppConfig) {
  return config.DATA_ENCRYPTION_KEY ?? `dev-only:${config.JWT_SECRET}`;
}

/** Push (free, Expo) and optional WhatsApp alerts for people who opted in. */
function createNotifier(config: AppConfig, db: Db, logger?: ContextOverrides['logger']): Notifier {
  const push = config.PUSH_ENABLED
    ? new ExpoPushNotifier(db, config.EXPO_ACCESS_TOKEN, logger)
    : new LogNotifier(logger);
  if (!config.WHATSAPP_TOKEN || !config.WHATSAPP_PHONE_NUMBER_ID) return push;
  const repos = createRepositories(db);
  const whatsapp = new WhatsAppCloudNotifier(
    {
      async phoneIfConsented(userId) {
        if (!(await repos.consents.isGranted(userId, 'whatsapp'))) return null;
        return (await repos.users.findById(userId))?.phoneE164 ?? null;
      },
    },
    {
      token: config.WHATSAPP_TOKEN,
      phoneNumberId: config.WHATSAPP_PHONE_NUMBER_ID,
      template: config.WHATSAPP_TEMPLATE,
      language: config.WHATSAPP_TEMPLATE_LANGUAGE,
    },
    logger,
  );
  return new FanOutNotifier([push, whatsapp]);
}
