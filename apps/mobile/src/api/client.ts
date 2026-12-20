import type {
  Category,
  CommunityEvent,
  Consent,
  DeviceLocation,
  Dispute,
  EmergencyContact,
  EventCodes,
  EventDetail,
  GeoPoint,
  JobCodes,
  KarmaSummary,
  Language,
  Me,
  MeResponse,
  Message,
  NewEvent,
  NewRide,
  NewSkillListing,
  NewTask,
  Offer,
  Passport,
  Payment,
  PaymentInstructions,
  Perspective,
  Place,
  PlaceDetail,
  PlaceKind,
  Problem,
  Progress,
  PublicWorkerCard,
  Rating,
  ReportReason,
  ReportReceipt,
  ReportTarget,
  Ride,
  RideBooking,
  RideDetail,
  RideSettle,
  Session,
  SkillListing,
  SkillSession,
  SosResult,
  SuggestedWorker,
  SupportTicket,
  SupportTicketDetail,
  Task,
  TaskDetail,
  TicketKind,
  VerificationCheck,
  VerificationState,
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
  /** Website step of app sign-in: returns a one-time code for the app (PKCE). */
  startHandoff(idToken: string, codeChallenge: string): Promise<{ code: string }>;
  /** App step: redeem the website's code with the PKCE verifier. */
  redeemHandoff(
    code: string,
    codeVerifier: string,
    device: { fingerprint: string; platform: 'android' | 'ios' | 'web' },
  ): Promise<Session>;
  signOut(): Promise<void>;

  // Me
  getMe(): Promise<MeResponse>;
  updateMe(patch: {
    displayName?: string;
    language?: Language;
    area?: string | null;
    birthYear?: number;
    confirmAdult?: true;
  }): Promise<Me>;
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
  /** A copy of everything KREDIT holds about me, as JSON (right to access). */
  exportMyData(): Promise<unknown>;
  setEmergencyContact(contact: { name: string; phone: string } | null): Promise<EmergencyContact>;

  // Safety
  sos(location: DeviceLocation, taskId?: string): Promise<SosResult>;

  // Verification
  getVerification(): Promise<VerificationState>;
  /** Uploads a photo (camera URI or blob URL) and returns its storage URL. */
  uploadPhoto(
    purpose: 'task_photo' | 'profile_photo' | 'verification',
    uri: string,
  ): Promise<string>;
  submitSelfie(photoUrl: string): Promise<VerificationCheck>;
  submitPoliceCertificate(photoUrl: string, reference?: string): Promise<VerificationCheck>;
  vouchFor(workerId: string): Promise<void>;

  // Support and data requests
  listTickets(): Promise<SupportTicket[]>;
  getTicket(id: string): Promise<SupportTicketDetail>;
  openTicket(kind: TicketKind, subject: string, body: string): Promise<SupportTicket>;
  replyToTicket(id: string, body: string): Promise<void>;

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

  // Progress: levels, badges, streaks and weekly quests
  getProgress(): Promise<Progress>;

  // Shared rides (fuel cost-share only, never a taxi)
  /** Only call after the driver ticked the cost-share promise on screen. */
  offerRide(input: NewRide): Promise<Ride>;
  searchRides(query: { from: GeoPoint; to: GeoPoint; date?: string }): Promise<Ride[]>;
  listMyRides(): Promise<{ driving: Ride[]; riding: Ride[] }>;
  getRide(id: string): Promise<RideDetail>;
  requestSeat(rideId: string, settle: RideSettle): Promise<RideBooking>;
  respondToSeat(rideId: string, bookingId: string, accept: boolean): Promise<RideBooking>;
  cancelSeat(rideId: string, bookingId: string): Promise<RideBooking>;
  cancelRide(rideId: string): Promise<void>;
  confirmArrival(rideId: string): Promise<RideDetail & { driverKarma: number }>;

  // Skill exchange and freelance help
  createSkill(input: NewSkillListing): Promise<SkillListing>;
  setSkillStatus(id: string, status: 'active' | 'paused'): Promise<SkillListing>;
  searchSkills(query: {
    near: GeoPoint;
    q?: string;
    exchange?: 'money' | 'karma';
  }): Promise<SkillListing[]>;
  listMySkills(): Promise<{ listings: SkillListing[]; sessions: SkillSession[] }>;
  requestSkill(
    listingId: string,
    exchange: 'money' | 'karma',
    message: string,
  ): Promise<SkillSession>;
  respondToSkill(sessionId: string, accept: boolean): Promise<void>;
  cancelSkill(sessionId: string): Promise<void>;
  completeSkill(sessionId: string, stars: number): Promise<void>;

  // Place ratings (hotels, homestays, villas, shops)
  searchPlaces(query: { near: GeoPoint; q?: string; kind?: PlaceKind }): Promise<Place[]>;
  addPlace(input: {
    name: string;
    kind: PlaceKind;
    area?: string | null;
    location: GeoPoint;
  }): Promise<{ place: Place; existed: boolean }>;
  getPlace(id: string): Promise<PlaceDetail>;
  reviewPlace(
    id: string,
    input: {
      perspective: Perspective;
      stars: number;
      tags: string[];
      comment?: string | null;
      location?: GeoPoint | null;
    },
  ): Promise<{ id: string; verifiedVisit: boolean; stars: number }>;

  // Reports (staff review every one)
  reportContent(input: {
    targetType: ReportTarget;
    targetId: string;
    reason: ReportReason;
    details?: string | null;
  }): Promise<ReportReceipt>;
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
