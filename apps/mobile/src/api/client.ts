import type {
  Category,
  CommunityEvent,
  Consent,
  DeviceLocation,
  Dispute,
  EventCodes,
  EventDetail,
  Flag,
  GeoPoint,
  JobCodes,
  KarmaSummary,
  Language,
  Me,
  MeResponse,
  Message,
  NewEvent,
  NewTask,
  Offer,
  Passport,
  Payment,
  PaymentInstructions,
  Problem,
  PublicWorkerCard,
  Rating,
  Session,
  SuggestedWorker,
  Task,
  TaskDetail,
  UserRisk,
  WorkerOffer,
  WorkerProfile,
} from './types';

/**
 * Everything the app can ask of KREDIT. Two implementations exist: `HttpApi` talks to the real
 * server, `DemoApi` runs fully in the browser with sample data. Screens depend only on this
 * interface, so they cannot tell the difference.
 */
export interface KreditApi {
  readonly mode: 'live' | 'demo';

  // Identity
  signIn(
    idToken: string,
    device: { fingerprint: string; platform: 'android' | 'ios' | 'web' },
  ): Promise<Session>;
  signOut(): Promise<void>;

  // Me
  getMe(): Promise<MeResponse>;
  updateMe(patch: { displayName?: string; language?: Language; area?: string | null }): Promise<Me>;
  upsertWorkerProfile(input: {
    headline?: string | null;
    skills?: string[];
    radiusKm?: number;
    location?: GeoPoint;
    upiVpa?: string | null;
    yearsExperience?: number | null;
  }): Promise<WorkerProfile>;
  setAvailability(isAvailable: boolean, location?: DeviceLocation): Promise<WorkerProfile>;
  recordConsent(purpose: Consent['purpose'], granted: boolean, version: string): Promise<void>;
  syncContacts(phones: string[]): Promise<{ stored: number }>;
  deleteAccount(): Promise<void>;

  // Catalog
  listCategories(): Promise<Category[]>;

  // Tasks
  postTask(input: NewTask): Promise<Task>;
  listTasks(as: 'customer' | 'worker'): Promise<Task[]>;
  getTask(id: string): Promise<TaskDetail>;
  suggestWorkers(taskId: string): Promise<SuggestedWorker[]>;
  sendOffers(taskId: string, workerIds: string[]): Promise<Offer[]>;
  cancelTask(taskId: string, reason?: string): Promise<Task>;
  getCodes(taskId: string): Promise<JobCodes>;
  startTask(taskId: string, code: string, location?: DeviceLocation): Promise<Task>;
  completeTask(taskId: string, code: string, location?: DeviceLocation): Promise<Task>;
  reportNoShow(taskId: string): Promise<Task>;
  listMessages(taskId: string): Promise<Message[]>;
  sendMessage(taskId: string, body: string): Promise<Message>;

  // Offers (worker)
  listOffers(): Promise<WorkerOffer[]>;
  respondToOffer(offerId: string, accept: boolean): Promise<void>;

  // Payments
  getPaymentInstructions(taskId: string): Promise<PaymentInstructions>;
  reportPayment(taskId: string, amountPaise: number, upiReference: string): Promise<Payment>;
  confirmPayment(taskId: string, received: boolean, note?: string): Promise<void>;

  // Ratings and disputes
  rate(taskId: string, stars: number, tags: string[], comment?: string): Promise<Rating>;
  listRatings(taskId: string): Promise<Rating[]>;
  raiseDispute(taskId: string, kind: Dispute['kind'], description: string): Promise<void>;

  // Karma
  getKarma(): Promise<KarmaSummary>;
  getPassport(): Promise<Passport>;
  getPublicWorker(userId: string): Promise<PublicWorkerCard>;

  // Events
  listEvents(near: GeoPoint): Promise<CommunityEvent[]>;
  listMyEvents(): Promise<{ leading: CommunityEvent[]; joined: CommunityEvent[] }>;
  getEvent(id: string): Promise<EventDetail>;
  createEvent(input: NewEvent): Promise<CommunityEvent>;
  joinEvent(id: string): Promise<void>;
  leaveEvent(id: string): Promise<void>;
  getEventCodes(id: string): Promise<EventCodes>;
  checkIn(
    id: string,
    code: string,
    location: DeviceLocation,
    direction: 'in' | 'out',
  ): Promise<void>;
  completeEvent(
    id: string,
    absentUserIds: string[],
  ): Promise<{ attendees: number; awarded: number }>;

  // Admin
  listFlags(): Promise<Flag[]>;
  reviewFlag(flagId: string, status: 'dismissed' | 'actioned'): Promise<void>;
  getUserRisk(userId: string): Promise<UserRisk>;
  listDisputes(): Promise<Dispute[]>;
  setKarmaFrozen(userId: string, frozen: boolean, reason: string): Promise<void>;
}

/** An error from the API, carrying the stable `rule` name for business-rule failures. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly rule?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static from(problem: Problem): ApiError {
    return new ApiError(
      problem.status,
      problem.code,
      problem.detail ?? problem.code,
      problem.details?.rule,
    );
  }
}

/** Turns any thrown value into a sentence a person can read. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && /fetch|network/i.test(error.message)) {
    return 'No connection. Check your internet and try again.';
  }
  return 'Something went wrong. Please try again.';
}
