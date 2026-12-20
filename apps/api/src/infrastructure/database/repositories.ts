import type { Repositories, UnitOfWork } from '../../application/repositories.js';
import { DrizzleCategoryRepository } from '../../modules/catalog/infrastructure/drizzle-categories.js';
import { DrizzleEventRepository } from '../../modules/events/infrastructure/drizzle-events.js';
import { DrizzleAuthHandoffRepository } from '../../modules/identity/infrastructure/drizzle-handoffs.js';
import { DrizzleSessionRepository } from '../../modules/identity/infrastructure/drizzle-sessions.js';
import {
  DrizzleMessageRepository,
  DrizzleOfferRepository,
  DrizzleTaskRepository,
} from '../../modules/jobs/infrastructure/drizzle-jobs.js';
import { DrizzleKarmaRepository } from '../../modules/karma/infrastructure/drizzle-karma.js';
import { DrizzleCandidateFinder } from '../../modules/matching/infrastructure/drizzle-candidate-finder.js';
import { DrizzlePaymentRepository } from '../../modules/payments/infrastructure/drizzle-payments.js';
import { DrizzlePlaceRepository } from '../../modules/places/infrastructure/drizzle-places.js';
import { DrizzleRatingRepository } from '../../modules/ratings/infrastructure/drizzle-ratings.js';
import {
  DrizzleCommunityAdminQueries,
  DrizzleReportRepository,
} from '../../modules/reports/infrastructure/drizzle-reports.js';
import { DrizzleRideRepository } from '../../modules/rides/infrastructure/drizzle-rides.js';
import { DrizzleSkillRepository } from '../../modules/skills/infrastructure/drizzle-skills.js';
import {
  DrizzleOpsQueries,
  DrizzleStaffInviteRepository,
  DrizzleStaffRepository,
  DrizzleStaffSessionRepository,
} from '../../modules/staff/infrastructure/drizzle-staff.js';
import { DrizzleTicketRepository } from '../../modules/support/infrastructure/drizzle-support.js';
import {
  DrizzleAuditRepository,
  DrizzleDisputeRepository,
  DrizzleFlagRepository,
  DrizzleLocationRepository,
  DrizzleRiskQueries,
} from '../../modules/trust-safety/infrastructure/drizzle-trust-safety.js';
import {
  DrizzleConsentRepository,
  DrizzleContactRepository,
  DrizzleDeviceRepository,
  DrizzleUserRepository,
  DrizzleWorkerProfileRepository,
} from '../../modules/users/infrastructure/drizzle-users.js';
import {
  DrizzleVerificationRepository,
  DrizzleVouchRepository,
} from '../../modules/verification/infrastructure/drizzle-verification.js';
import type { Db } from './client.js';

export function createRepositories(db: Db): Repositories {
  return {
    users: new DrizzleUserRepository(db),
    workerProfiles: new DrizzleWorkerProfileRepository(db),
    devices: new DrizzleDeviceRepository(db),
    consents: new DrizzleConsentRepository(db),
    contacts: new DrizzleContactRepository(db),
    sessions: new DrizzleSessionRepository(db),
    authHandoffs: new DrizzleAuthHandoffRepository(db),
    categories: new DrizzleCategoryRepository(db),
    tasks: new DrizzleTaskRepository(db),
    offers: new DrizzleOfferRepository(db),
    messages: new DrizzleMessageRepository(db),
    candidates: new DrizzleCandidateFinder(db),
    payments: new DrizzlePaymentRepository(db),
    ratings: new DrizzleRatingRepository(db),
    karma: new DrizzleKarmaRepository(db),
    disputes: new DrizzleDisputeRepository(db),
    flags: new DrizzleFlagRepository(db),
    audit: new DrizzleAuditRepository(db),
    locations: new DrizzleLocationRepository(db),
    riskQueries: new DrizzleRiskQueries(db),
    events: new DrizzleEventRepository(db),
    staff: new DrizzleStaffRepository(db),
    staffInvites: new DrizzleStaffInviteRepository(db),
    staffSessions: new DrizzleStaffSessionRepository(db),
    opsQueries: new DrizzleOpsQueries(db),
    tickets: new DrizzleTicketRepository(db),
    verifications: new DrizzleVerificationRepository(db),
    vouches: new DrizzleVouchRepository(db),
    rides: new DrizzleRideRepository(db),
    skills: new DrizzleSkillRepository(db),
    places: new DrizzlePlaceRepository(db),
    reports: new DrizzleReportRepository(db),
    communityAdmin: new DrizzleCommunityAdminQueries(db),
  };
}

export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(private readonly db: Db) {}

  run<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(createRepositories(tx as unknown as Db)));
  }
}
