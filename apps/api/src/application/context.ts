import type {
  AccessTokenService,
  IdentityVerifier,
} from '../modules/identity/application/ports.js';
import type { Notifier } from '../modules/notifications/application/ports.js';
import type { StaffTokenService } from '../modules/staff/application/ports.js';
import type { FileStorage } from '../modules/uploads/application/uploads.js';
import type { Clock } from '../shared/domain/clock.js';
import type { Role } from '../shared/domain/types.js';
import type { FieldCipher } from '../shared/security/field-crypto.js';
import type { Repositories, UnitOfWork } from './repositories.js';

/** Everything a use case may depend on. Built once in the composition root (src/container.ts). */
export interface AppContext {
  /** Non-transactional repositories, for reads. */
  repos: Repositories;
  /** Transactional boundary, for writes that touch several aggregates. */
  uow: UnitOfWork;
  clock: Clock;
  identity: IdentityVerifier;
  tokens: AccessTokenService;
  notifier: Notifier;
  storage: FileStorage;
  /** Encrypts sensitive columns (2FA secrets, emergency contacts) with a key outside the database. */
  cipher: FieldCipher;
  /** Admin portal: token service and session policy. */
  staff: {
    tokens: StaffTokenService;
    sessionTtlSeconds: number;
    portalUrl: string;
  };
  settings: {
    hashPepper: string;
    refreshTokenTtlDays: number;
    publicBaseUrl: string;
  };
}

/** The authenticated caller of a use case. */
export interface Actor {
  userId: string;
  roles: Role[];
}
