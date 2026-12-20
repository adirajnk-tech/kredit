import type { StaffRole } from '../domain/permissions.js';

export interface StaffAccount {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  passwordHash: string;
  totpSecretEnc: string;
  totpLastCounter: number | null;
  status: 'active' | 'disabled';
  failedLogins: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  invitedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type StaffPatch = Partial<
  Pick<
    StaffAccount,
    | 'name'
    | 'role'
    | 'passwordHash'
    | 'totpSecretEnc'
    | 'totpLastCounter'
    | 'status'
    | 'failedLogins'
    | 'lockedUntil'
    | 'lastLoginAt'
  >
>;

export interface StaffRepository {
  findById(id: string): Promise<StaffAccount | null>;
  findByEmail(email: string): Promise<StaffAccount | null>;
  create(
    account: Omit<
      StaffAccount,
      'updatedAt' | 'failedLogins' | 'lockedUntil' | 'lastLoginAt' | 'totpLastCounter' | 'status'
    >,
  ): Promise<StaffAccount>;
  update(id: string, patch: StaffPatch, now: Date): Promise<StaffAccount>;
  list(): Promise<StaffAccount[]>;
  countActiveOwners(): Promise<number>;
}

export interface StaffInvite {
  id: string;
  email: string;
  role: StaffRole;
  tokenHash: string;
  totpSecretEnc: string;
  invitedBy: string | null;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface StaffInviteRepository {
  create(invite: Omit<StaffInvite, 'usedAt' | 'revokedAt'>): Promise<StaffInvite>;
  findByTokenHash(tokenHash: string): Promise<StaffInvite | null>;
  findById(id: string): Promise<StaffInvite | null>;
  /** Marks the invite used only if it is still open. False when someone used it first. */
  markUsed(id: string, now: Date): Promise<boolean>;
  revoke(id: string, now: Date): Promise<void>;
  revokeOpenFor(email: string, now: Date): Promise<void>;
  listOpen(now: Date): Promise<StaffInvite[]>;
}

export interface StaffSession {
  id: string;
  staffId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface StaffSessionRepository {
  create(session: {
    id: string;
    staffId: string;
    userAgent: string | null;
    ip: string | null;
    expiresAt: Date;
    now: Date;
  }): Promise<void>;
  findById(id: string): Promise<StaffSession | null>;
  revoke(id: string, now: Date): Promise<void>;
  revokeAllFor(staffId: string, now: Date): Promise<void>;
}

export interface StaffClaims {
  staffId: string;
  sessionId: string;
}

export interface StaffTokenService {
  issue(claims: StaffClaims, ttlSeconds: number): Promise<string>;
  verify(token: string): Promise<StaffClaims>;
}

/** The signed-in admin portal member performing an action. */
export interface StaffActor {
  staffId: string;
  sessionId: string;
  role: StaffRole;
  email: string;
  name: string;
}

export interface DashboardStats {
  generatedAt: Date;
  users: {
    total: number;
    workers: number;
    customers: number;
    leaders: number;
    suspended: number;
    newLast7Days: number;
  };
  activity: {
    activeWorkers30d: number;
    activeCustomers30d: number;
    tasksOpen: number;
    tasksInProgress: number;
    tasksPaid30d: number;
    paidPaise30d: number;
    repeatHireRate30d: number | null;
  };
  trust: {
    openFlags: number;
    highFlags: number;
    openDisputes: number;
    frozenKarma: number;
    openTickets: number;
    overdueTickets: number;
  };
  signupsByDay: { day: string; count: number }[];
  jobsByCategory: { category: string; count: number }[];
  jobsByArea: { area: string; count: number }[];
}

export interface UserSearchRow {
  id: string;
  displayName: string | null;
  phoneE164: string | null;
  email: string | null;
  area: string | null;
  roles: string[];
  status: string;
  karmaFrozen: boolean;
  createdAt: Date;
}

export interface AuditRow {
  id: string;
  actorId: string | null;
  staffId: string | null;
  staffName: string | null;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: Date;
}

export interface UserTaskRow {
  id: string;
  title: string;
  categorySlug: string;
  status: string;
  role: 'customer' | 'worker';
  budgetPaise: number | null;
  createdAt: Date;
}

/** Read models for the admin dashboard and user search. */
export interface OpsQueries {
  dashboard(now: Date): Promise<DashboardStats>;
  /** Search by name, exact phone (any format), email, or user id. */
  searchUsers(query: string, limit: number): Promise<UserSearchRow[]>;
  recentUsers(limit: number): Promise<UserSearchRow[]>;
  tasksForUser(userId: string, limit: number): Promise<UserTaskRow[]>;
  auditLog(filter: { targetId?: string; limit: number; before?: Date }): Promise<AuditRow[]>;
}
