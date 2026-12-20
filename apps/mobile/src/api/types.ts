/**
 * Response and request shapes of the KREDIT API (see docs/api/README.md and /docs on a running
 * server). Dates arrive as ISO strings. Money is integer paise.
 */

export type Role = 'customer' | 'worker' | 'leader' | 'admin';
export type Language = 'en' | 'hi' | 'kok' | 'mr';
export type KarmaBand = 'new' | 'rising' | 'trusted' | 'top';
export type RiskTier = 'clear' | 'watch' | 'hold';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface DeviceLocation extends GeoPoint {
  accuracyM?: number;
  mocked?: boolean;
}

export interface Me {
  id: string;
  phone: string | null;
  email: string | null;
  displayName: string | null;
  photoUrl: string | null;
  language: Language;
  area: string | null;
  home: GeoPoint | null;
  roles: Role[];
  status: 'active' | 'suspended' | 'deleted';
  createdAt: string;
}

export interface WorkerProfile {
  headline: string | null;
  bio: string | null;
  skills: string[];
  radiusKm: number;
  isAvailable: boolean;
  location: GeoPoint | null;
  upiVpa: string | null;
  yearsExperience: number | null;
  updatedAt: string;
}

export interface Consent {
  purpose: 'terms' | 'privacy' | 'contacts' | 'location';
  granted: boolean;
  version: string;
}

export interface MeResponse {
  user: Me;
  worker: WorkerProfile | null;
  consents: Consent[];
}

export interface Session {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: Me;
  isNewUser: boolean;
}

export interface Category {
  slug: string;
  names: Record<Language, string>;
  icon: string;
  minKarmaAmountPaise: number;
}

export type TaskStatus =
  | 'open'
  | 'offered'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'paid'
  | 'closed'
  | 'cancelled'
  | 'disputed';

export interface Task {
  id: string;
  customerId: string;
  categorySlug: string;
  title: string;
  description: string | null;
  lat: number;
  lng: number;
  addressText: string | null;
  budgetPaise: number;
  photoUrls: string[];
  scheduledFor: string;
  status: TaskStatus;
  assignedWorkerId: string | null;
  assignedAt: string | null;
  startedAt: string | null;
  startDistanceM: number | null;
  completedAt: string | null;
  closedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

export interface NewTask {
  categorySlug: string;
  title: string;
  description?: string | null;
  location: GeoPoint;
  addressText?: string | null;
  budgetPaise: number;
  scheduledFor: string;
}

export interface Offer {
  id: string;
  taskId: string;
  workerId: string;
  matchScore: number;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'superseded' | 'withdrawn';
  sentAt: string;
  expiresAt: string;
  respondedAt: string | null;
}

export interface Payment {
  id: string;
  taskId: string;
  payerId: string;
  payeeId: string;
  amountPaise: number;
  method: string;
  upiReference: string;
  payerVpa: string | null;
  status: 'reported' | 'confirmed' | 'disputed' | 'rejected';
  reportedAt: string;
  confirmedAt: string | null;
}

export interface TaskDetail {
  task: Task;
  viewerRole: 'customer' | 'worker';
  offers: Offer[];
  payment: Payment | null;
}

export interface ScoreBreakdown {
  karma: number;
  quality: number;
  reliability: number;
  mutual: number;
  paidThisWeek: number;
  nearness: number;
}

export interface SuggestedWorker {
  workerId: string;
  displayName: string | null;
  photoUrl: string | null;
  karmaScore: number;
  paidJobsLast7d: number;
  lifetimePaidJobs: number;
  hiredByContact: boolean;
  isNewWorker: boolean;
  distanceKm: number;
  matchScore: number;
  scoreBreakdown: ScoreBreakdown;
}

export interface WorkerOffer {
  offer: Offer;
  customer: { displayName: string | null; ratingsCount: number; rating: number };
  task: {
    id: string;
    categorySlug: string;
    title: string;
    description: string | null;
    budgetPaise: number;
    scheduledFor: string;
    approxLocation: GeoPoint;
  };
}

export interface JobCodes {
  startCode: string | null;
  finishCode: string | null;
}

export interface PaymentInstructions {
  payeeVpa: string;
  payeeName: string | null;
  suggestedAmountPaise: number;
  upiLink: string;
}

export interface Message {
  id: string;
  taskId: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export interface Rating {
  id: string;
  taskId: string;
  raterId: string;
  rateeId: string;
  direction: 'customer_to_worker' | 'worker_to_customer';
  stars: number;
  tags: string[];
  comment: string | null;
  createdAt: string;
  hidden?: boolean;
}

export interface KarmaEvent {
  id: string;
  source: 'job' | 'on_time' | 'no_show' | 'dispute' | 'event' | 'admin_adjustment';
  sourceId: string | null;
  points: number;
  weights: Record<string, unknown>;
  reason: string;
  createdAt: string;
}

export interface KarmaSummary {
  userId: string;
  score: number;
  band: KarmaBand;
  frozen: boolean;
  windowDays: number;
  maxScore: number;
  computedAt: string;
  events: KarmaEvent[];
}

export interface Passport {
  userId: string;
  memberSince: string;
  lifetimePaidJobs: number;
  lifetimeEarnedPaise: number;
  paidJobsLast7d: number;
  firstJobAt: string | null;
  categories: { slug: string; jobs: number }[];
  averageStars: number | null;
  ratingsCount: number;
  disputesLost: number;
}

export interface PublicWorkerCard {
  userId: string;
  displayName: string | null;
  photoUrl: string | null;
  area: string | null;
  headline: string | null;
  skills: string[];
  memberSince: string;
  karma: { score: number; band: KarmaBand; underReview: boolean };
  passport: {
    lifetimePaidJobs: number;
    paidJobsLast7d: number;
    averageStars: number | null;
    ratingsCount: number;
    categories: { slug: string; jobs: number }[];
    firstJobAt: string | null;
  };
  shareUrl: string;
  recentRatings: Pick<Rating, 'id' | 'stars' | 'tags' | 'comment' | 'direction' | 'createdAt'>[];
}

export interface CommunityEvent {
  id: string;
  leaderId: string;
  title: string;
  description: string | null;
  lat: number;
  lng: number;
  addressText: string | null;
  startsAt: string;
  endsAt: string;
  capacity: number;
  karmaPerPerson: number;
  status: 'scheduled' | 'completed' | 'cancelled';
}

export interface Attendance {
  eventId: string;
  userId: string;
  joinedAt: string;
  checkedInAt: string | null;
  checkInDistanceM: number | null;
  checkedOutAt: string | null;
}

export interface EventDetail {
  event: CommunityEvent;
  attendees: number;
  spotsLeft: number;
  isLeader: boolean;
  myAttendance: Attendance | null;
  attendance?: Attendance[];
}

export interface NewEvent {
  title: string;
  description?: string | null;
  location: GeoPoint;
  addressText?: string | null;
  startsAt: string;
  endsAt: string;
  capacity: number;
  karmaPerPerson: number;
}

export interface EventCodes {
  checkIn: string;
  checkOut: string;
  rotatesEverySeconds: number;
}

export type Severity = 'low' | 'medium' | 'high';

export interface Flag {
  id: string;
  userId: string;
  rule: string;
  severity: Severity;
  sourceId: string | null;
  details: Record<string, unknown>;
  status: 'open' | 'dismissed' | 'actioned';
  createdAt: string;
}

export interface UserRisk {
  userId: string;
  karmaFrozen: boolean;
  status: string;
  score: number;
  tier: RiskTier;
  flags: Flag[];
}

export interface Dispute {
  id: string;
  taskId: string;
  raisedBy: string;
  kind: 'payment_not_received' | 'quality' | 'no_show' | 'safety' | 'other';
  description: string;
  status: 'open' | 'resolved';
  outcome: string | null;
  createdAt: string;
}

/** RFC 9457 problem document returned by the API on errors. */
export interface Problem {
  status: number;
  code: string;
  detail?: string;
  details?: { rule?: string; issues?: unknown[] };
}
