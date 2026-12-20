import type { Severity } from '../domain/risk-rules.js';

export type DisputeKind = 'payment_not_received' | 'quality' | 'no_show' | 'safety' | 'other';
export type DisputeOutcome = 'worker_at_fault' | 'customer_at_fault' | 'no_fault';

export interface Dispute {
  id: string;
  taskId: string;
  raisedBy: string;
  kind: DisputeKind;
  description: string;
  status: 'open' | 'resolved';
  outcome: DisputeOutcome | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface DisputeRepository {
  create(
    dispute: Omit<Dispute, 'status' | 'outcome' | 'resolvedBy' | 'resolutionNote' | 'resolvedAt'>,
  ): Promise<Dispute>;
  findById(id: string): Promise<Dispute | null>;
  findOpenForTask(taskId: string): Promise<Dispute | null>;
  listByStatus(status: Dispute['status'], limit: number): Promise<Dispute[]>;
  resolve(
    id: string,
    input: { outcome: DisputeOutcome; resolvedBy: string; note: string; now: Date },
  ): Promise<Dispute>;
}

export type FlagStatus = 'open' | 'dismissed' | 'actioned';

export interface Flag {
  id: string;
  userId: string;
  rule: string;
  severity: Severity;
  sourceId: string | null;
  details: Record<string, unknown>;
  status: FlagStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export interface FlagRepository {
  raise(
    flag: Pick<Flag, 'id' | 'userId' | 'rule' | 'severity' | 'sourceId' | 'details' | 'createdAt'>,
  ): Promise<void>;
  /** True if the same rule already fired for this user and source (any status). */
  exists(userId: string, rule: string, sourceId: string | null): Promise<boolean>;
  openSeverities(userId: string): Promise<Severity[]>;
  listForUser(userId: string, limit: number): Promise<Flag[]>;
  findById(id: string): Promise<Flag | null>;
  listByStatus(status: FlagStatus, limit: number): Promise<Flag[]>;
  review(
    id: string,
    status: Exclude<FlagStatus, 'open'>,
    reviewerId: string,
    now: Date,
  ): Promise<Flag>;
}

export interface AuditRepository {
  record(entry: {
    id: string;
    actorId: string | null;
    /** Set when an admin portal account acted. */
    staffId?: string | null;
    action: string;
    targetType: string;
    targetId: string;
    details: Record<string, unknown>;
    now: Date;
  }): Promise<void>;
}

export interface LocationPing {
  id: string;
  userId: string;
  lat: number;
  lng: number;
  accuracyM: number | null;
  mocked: boolean;
  source: 'availability' | 'task_start' | 'task_complete' | 'event_check_in' | 'manual' | 'sos';
  recordedAt: Date;
}

export interface LocationRepository {
  record(ping: LocationPing): Promise<void>;
  latest(userId: string): Promise<LocationPing | null>;
}

/** Read models for batch fraud detection. */
export interface RiskQueries {
  /** Confirmed paid jobs since `since` as customer-worker edges. */
  paidEdgesSince(since: Date): Promise<{ customerId: string; workerId: string }[]>;
  /** Confirmed paid jobs per day for each worker who had any in the window, oldest day first. */
  dailyPaidCounts(since: Date, days: number): Promise<Map<string, number[]>>;
}
