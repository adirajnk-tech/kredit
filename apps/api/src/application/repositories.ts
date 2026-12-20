import type { CategoryRepository } from '../modules/catalog/application/ports.js';
import type { EventRepository } from '../modules/events/application/ports.js';
import type {
  AuthHandoffRepository,
  SessionRepository,
} from '../modules/identity/application/ports.js';
import type {
  MessageRepository,
  OfferRepository,
  TaskRepository,
} from '../modules/jobs/application/ports.js';
import type { KarmaRepository } from '../modules/karma/application/ports.js';
import type { CandidateFinder } from '../modules/matching/application/ports.js';
import type { PaymentRepository } from '../modules/payments/application/ports.js';
import type { PlaceRepository } from '../modules/places/application/ports.js';
import type { RatingRepository } from '../modules/ratings/application/ports.js';
import type {
  CommunityAdminQueries,
  ReportRepository,
} from '../modules/reports/application/ports.js';
import type { RideRepository } from '../modules/rides/application/ports.js';
import type { SkillRepository } from '../modules/skills/application/ports.js';
import type {
  OpsQueries,
  StaffInviteRepository,
  StaffRepository,
  StaffSessionRepository,
} from '../modules/staff/application/ports.js';
import type { TicketRepository } from '../modules/support/application/ports.js';
import type {
  AuditRepository,
  DisputeRepository,
  FlagRepository,
  LocationRepository,
  RiskQueries,
} from '../modules/trust-safety/application/ports.js';
import type {
  ConsentRepository,
  ContactRepository,
  DeviceRepository,
  UserRepository,
  WorkerProfileRepository,
} from '../modules/users/application/ports.js';
import type {
  VerificationRepository,
  VouchRepository,
} from '../modules/verification/application/ports.js';

/**
 * Every persistence port, bundled so a use case can run several of them in one transaction.
 * Use cases depend on this interface only; the Drizzle implementation lives in infrastructure.
 */
export interface Repositories {
  users: UserRepository;
  workerProfiles: WorkerProfileRepository;
  devices: DeviceRepository;
  consents: ConsentRepository;
  contacts: ContactRepository;
  sessions: SessionRepository;
  authHandoffs: AuthHandoffRepository;
  categories: CategoryRepository;
  tasks: TaskRepository;
  offers: OfferRepository;
  messages: MessageRepository;
  candidates: CandidateFinder;
  payments: PaymentRepository;
  ratings: RatingRepository;
  karma: KarmaRepository;
  disputes: DisputeRepository;
  flags: FlagRepository;
  audit: AuditRepository;
  locations: LocationRepository;
  riskQueries: RiskQueries;
  events: EventRepository;
  staff: StaffRepository;
  staffInvites: StaffInviteRepository;
  staffSessions: StaffSessionRepository;
  opsQueries: OpsQueries;
  tickets: TicketRepository;
  verifications: VerificationRepository;
  vouches: VouchRepository;
  rides: RideRepository;
  skills: SkillRepository;
  places: PlaceRepository;
  reports: ReportRepository;
  communityAdmin: CommunityAdminQueries;
}

/** Runs `work` inside one database transaction. Everything commits or nothing does. */
export interface UnitOfWork {
  run<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
}
