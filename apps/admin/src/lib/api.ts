/** Typed client for the admin API (/admin/v1). The session token lives in sessionStorage only. */
export const API_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3000';

const TOKEN_KEY = 'kredit-admin-session';

export type StaffRole = 'owner' | 'ops' | 'support' | 'viewer';

export interface Staff {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  status: 'active' | 'disabled';
  permissions: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown,
  ) {
    super(message);
  }
}

export const session = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token: string) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

let onSignedOut: () => void = () => {};
export const setSignedOutHandler = (fn: () => void) => {
  onSignedOut = fn;
};

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = session.get();
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${API_URL}/admin/v1${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the KREDIT server. Check your connection.', null);
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as { detail?: string } | null;
  if (!res.ok) {
    if (res.status === 401 && token) {
      session.clear();
      onSignedOut();
    }
    throw new ApiError(res.status, data?.detail ?? `Request failed (${res.status})`, data);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

export interface LoginResult {
  token: string;
  expiresAt: string;
  staff: Staff;
}

export interface Dashboard {
  generatedAt: string;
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

export interface UserRow {
  id: string;
  displayName: string | null;
  phone: string | null;
  email: string | null;
  area: string | null;
  roles: string[];
  status: string;
  karmaFrozen: boolean;
  createdAt: string;
}

export interface Flag {
  id: string;
  userId: string;
  rule: string;
  severity: 'low' | 'medium' | 'high';
  details: Record<string, unknown>;
  status: string;
  createdAt: string;
}

export interface UserDetail {
  user: UserRow & { language: string; deletedAt: string | null };
  worker: {
    headline: string | null;
    skills: string[];
    radiusKm: number;
    isAvailable: boolean;
    upiVpa: string | null;
    yearsExperience: number | null;
  } | null;
  karma: {
    score: number;
    band: string;
    frozen: boolean;
    events: { id: string; source: string; points: number; reason: string; createdAt: string }[];
  } | null;
  passport: {
    lifetimePaidJobs: number;
    lifetimeEarnedPaise: number;
    averageStars: number | null;
    ratingsCount: number;
    disputesLost: number;
    memberSince: string;
  } | null;
  risk: { score: number; tier: string; flags: Flag[] };
  tasks: {
    id: string;
    title: string;
    categorySlug: string;
    status: string;
    role: string;
    budgetPaise: number | null;
    createdAt: string;
  }[];
  consents: { purpose: string; version: string; granted: boolean; createdAt: string }[];
}

export interface Dispute {
  id: string;
  taskId: string;
  raisedBy: string;
  kind: string;
  description: string;
  status: string;
  outcome: string | null;
  createdAt: string;
}

export interface Ticket {
  id: string;
  reference: string;
  userId: string | null;
  channel: string;
  kind: string;
  subject: string;
  contact: string | null;
  status: 'open' | 'waiting_on_user' | 'resolved';
  dueAt: string;
  createdAt: string;
  resolvedAt: string | null;
  messages?: {
    id: string;
    userId: string | null;
    staffId: string | null;
    body: string;
    internal: boolean;
    createdAt: string;
  }[];
}

export interface AuditRow {
  id: string;
  staffName: string | null;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface VerificationItem {
  id: string;
  userId: string;
  kind: 'selfie' | 'police' | 'id_seen' | 'host_property';
  status: 'pending' | 'approved' | 'rejected';
  reference: string | null;
  evidenceUrl: string | null;
  submittedAt: string;
}

export interface VerificationSummary {
  level: number;
  badges: string[];
  checks: {
    id: string;
    kind: string;
    status: string;
    note: string | null;
    createdAt: string;
    expiresAt: string | null;
  }[];
}

export type ReportTarget = 'ride' | 'skill' | 'place' | 'place_review' | 'user';
export interface ReportGroup {
  targetType: ReportTarget;
  targetId: string;
  reporters: number;
  reasons: { reason: string; count: number }[];
  firstReportedAt: string;
  details: string[];
  target: { exists: boolean; label: string; ownerId: string | null; status: string };
}
export interface CommunityOverview {
  windowDays: number;
  stats: {
    openRides: number;
    ridesSince: number;
    activeSkills: number;
    sessionsSince: number;
    places: number;
    reviewsSince: number;
    openReports: number;
  };
  rides: {
    id: string;
    driverId: string;
    driverName: string | null;
    fromLabel: string;
    toLabel: string;
    departAt: string;
    seats: number;
    status: string;
    createdAt: string;
  }[];
  skills: {
    id: string;
    userId: string;
    userName: string | null;
    title: string;
    exchange: string;
    status: string;
    createdAt: string;
  }[];
  places: {
    id: string;
    name: string;
    kind: string;
    area: string | null;
    status: string;
    reviews: number;
    createdAt: string;
  }[];
}
