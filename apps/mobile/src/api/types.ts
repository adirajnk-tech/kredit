/**
 * Response and request shapes of the KREDIT API (see docs/api/README.md and /docs on a running
 * server). Dates arrive as ISO strings. Money is integer paise.
 */

export type Role = 'customer' | 'worker' | 'leader';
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
  birthYear?: number | null;
  /** The person confirmed they are 18 or older (required to post or take jobs). */
  adultConfirmed?: boolean;
  emergencyContactName?: string | null;
  hasEmergencyContact?: boolean;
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
  purpose: 'terms' | 'privacy' | 'contacts' | 'location' | 'whatsapp';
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
  /** 1 = best fit. The app never shows how the rank is computed, only plain reasons. */
  rank: number;
  reasons: string[];
  badges?: string[];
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
  /** Shown to the reader when the message looks like a scam (advance fee, OTP request). */
  warning?: string | null;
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
  source:
    | 'job'
    | 'on_time'
    | 'no_show'
    | 'dispute'
    | 'event'
    | 'ride'
    | 'skill'
    | 'vouch'
    | 'admin_adjustment';
  sourceId: string | null;
  points: number;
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
  verification?: { level: number; badges: VerificationBadge[] };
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

export type VerificationBadge =
  'phone' | 'selfie' | 'id_seen' | 'police' | 'vouched' | 'host_verified';

export interface VerificationCheck {
  id: string;
  kind: 'selfie' | 'id_seen' | 'police' | 'host_property';
  status: 'pending' | 'approved' | 'rejected';
  reference: string | null;
  /** Why it was sent back, when rejected. */
  note: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  expiresAt: string | null;
}

export interface VerificationState {
  level: number;
  badges: VerificationBadge[];
  checks: VerificationCheck[];
  vouches: { received: number; needed: number };
  /** null once verified; otherwise how many more jobs before a check is needed. */
  jobsLeftBeforeCheck: number | null;
}

export type TicketKind =
  | 'help'
  | 'grievance'
  | 'safety'
  | 'data_access'
  | 'data_correction'
  | 'data_erasure'
  | 'consent_withdrawal';

export interface SupportTicket {
  id: string;
  reference: string;
  kind: TicketKind;
  subject: string;
  status: 'open' | 'waiting_on_user' | 'resolved';
  dueAt: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface SupportTicketDetail extends SupportTicket {
  messages: { id: string; fromKredit: boolean; body: string; createdAt: string }[];
}

export interface EmergencyContact {
  name: string | null;
  phone: string | null;
}

export interface SosResult {
  reference: string;
  emergencyNumbers: readonly { label: string; number: string }[];
  emergencyContact: EmergencyContact | null;
  shareMessage: string;
}

/* ---------- Community: shared rides, skills, place ratings, progress ---------- */

export type Vehicle = 'car' | 'bike' | 'scooter';
export type RideSettle = 'upi' | 'karma';
export type NamedPoint = GeoPoint & { label: string };

export interface Ride {
  id: string;
  driverId: string;
  vehicle: Vehicle;
  from: NamedPoint;
  to: NamedPoint;
  departAt: string;
  seats: number;
  seatsLeft: number;
  distanceKm: number;
  fuel: {
    totalPaise: number;
    mileageKmpl: number;
    pricePerLitrePaise: number;
    sharePaiseIfFull: number;
    sharePaiseIfOne: number;
  };
  note: string | null;
  status: 'open' | 'full' | 'completed' | 'cancelled';
  driver: { id: string; displayName: string | null; badges: string[] };
}

export interface RideBooking {
  id: string;
  rideId: string;
  settle: RideSettle;
  status: 'requested' | 'accepted' | 'declined' | 'cancelled' | 'completed';
  sharePaise: number | null;
  createdAt: string;
}

export interface RideDetail {
  ride: Ride;
  /** Shared only with riders the driver accepted. */
  driverPhone: string | null;
  viewerRole: 'driver' | 'rider' | 'viewer';
  myBooking: RideBooking | null;
  riders:
    | (RideBooking & { rider: { id: string; displayName: string | null; phone: string | null } })[]
    | null;
  payTo: { upiVpa: string; name: string | null; upiLink: string } | null;
}

export interface NewRide {
  vehicle: Vehicle;
  from: NamedPoint;
  to: NamedPoint;
  departAt: string;
  seats: number;
  mileageKmpl?: number;
  fuelPricePaise?: number;
  note?: string | null;
}

export type SkillExchange = 'money' | 'karma' | 'either';

export interface SkillListing {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  tags: string[];
  exchange: SkillExchange;
  ratePaise: number | null;
  area: string | null;
  remote: boolean;
  status: 'active' | 'paused' | 'hidden';
  createdAt: string;
  distanceKm?: number;
  provider?: { id: string; displayName: string | null; badges: string[] };
}

export interface NewSkillListing {
  title: string;
  description?: string | null;
  tags?: string[];
  exchange: SkillExchange;
  ratePaise?: number | null;
  location: GeoPoint;
  area?: string | null;
  remote?: boolean;
}

export interface SkillSession {
  id: string;
  listingId: string;
  exchange: 'money' | 'karma';
  message: string;
  status: 'requested' | 'accepted' | 'declined' | 'cancelled' | 'completed';
  stars: number | null;
  completedAt: string | null;
  createdAt: string;
  role: 'provider' | 'learner';
  title: string;
  /** The phone number appears only after the helper accepts. */
  otherPerson: { id: string | null; displayName: string | null; phone: string | null };
}

export type PlaceKind = 'hotel' | 'homestay' | 'villa' | 'restaurant' | 'shop' | 'other';
export type Perspective = 'guest' | 'worker';

export interface PlaceScore {
  stars: number | null;
  count: number;
  tags: string[];
}

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  area: string | null;
  lat: number;
  lng: number;
  distanceKm: number | null;
  guests: PlaceScore;
  workers: PlaceScore;
}

export interface PlaceReview {
  id: string;
  perspective: Perspective;
  stars: number;
  tags: string[];
  comment: string | null;
  verifiedVisit: boolean;
  by: string;
  mine: boolean;
  at: string;
}

export interface PlaceDetail extends Place {
  tagOptions: Record<Perspective, string[]>;
  recent: PlaceReview[];
}

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: string;
  earned: boolean;
}

export interface Quest {
  id: string;
  title: string;
  icon: string;
  progress: number;
  goal: number;
  done: boolean;
}

export interface Progress {
  level: number;
  levelName: string;
  nextLevelName: string | null;
  /** 0..1 */
  toNextLevel: number;
  streakWeeks: number;
  badges: Badge[];
  quests: Quest[];
  questsResetAt: string;
}

// Reports

export type ReportTarget = 'ride' | 'skill' | 'place' | 'place_review' | 'user';
export type ReportReason = 'unsafe' | 'scam' | 'fake' | 'offensive' | 'wrong_info' | 'other';
export interface ReportReceipt {
  received: boolean;
  duplicate: boolean;
  message: string;
}
