import type {
  AccessTokenService,
  IdentityVerifier,
} from '../modules/identity/application/ports.js';
import type { Clock } from '../shared/domain/clock.js';
import type { Role } from '../shared/domain/types.js';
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
