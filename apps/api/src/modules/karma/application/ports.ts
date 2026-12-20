export type KarmaSource =
  | 'job'
  | 'on_time'
  | 'no_show'
  | 'dispute'
  | 'event'
  | 'admin_adjustment'
  | 'vouch'
  | 'ride'
  | 'skill';

export interface KarmaEvent {
  id: string;
  userId: string;
  source: KarmaSource;
  sourceId: string | null;
  points: number;
  weights: Record<string, unknown>;
  reason: string;
  createdAt: Date;
}

export interface WorkerStats {
  lifetimePaidJobs: number;
  lifetimeEarnedPaise: number;
  paidJobsLast7d: number;
  firstJobAt: Date | null;
  categories: { slug: string; jobs: number }[];
  averageStars: number | null;
  ratingsCount: number;
  disputesLost: number;
}

export interface KarmaRepository {
  append(event: KarmaEvent): Promise<void>;
  listSince(userId: string, since: Date): Promise<KarmaEvent[]>;
  /** Karma-earning job events (points > 0 and source job) recorded for the user since `since`. */
  countJobEventsSince(userId: string, since: Date): Promise<number>;
  hasEventFor(userId: string, source: KarmaSource, sourceId: string): Promise<boolean>;
  workerStats(userId: string, now: Date): Promise<WorkerStats>;
}
