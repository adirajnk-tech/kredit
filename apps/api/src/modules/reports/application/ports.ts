import type { ContentReport, ReportStatus, ReportTarget } from '../domain/report.js';

export interface ReportRepository {
  /** Returns null if this person already reported this target. */
  create(
    r: Omit<ContentReport, 'status' | 'resolvedBy' | 'resolvedAt' | 'resolution' | 'createdAt'>,
    now: Date,
  ): Promise<ContentReport | null>;
  countByReporterSince(reporterId: string, since: Date): Promise<number>;
  listOpen(limit: number): Promise<ContentReport[]>;
  countOpen(): Promise<number>;
  listByReporter(reporterId: string): Promise<ContentReport[]>;
  /** Erasure: the free-text details may hold personal data; the report itself stays for staff. */
  clearDetailsBy(reporterId: string, now: Date): Promise<void>;
  resolveTarget(
    targetType: ReportTarget,
    targetId: string,
    input: { status: ReportStatus; staffId: string; resolution: string; now: Date },
  ): Promise<number>;
}

/** Read-only numbers and recent items for the admin Community page. */
export interface CommunityAdminQueries {
  overview(since: Date): Promise<{
    openRides: number;
    ridesSince: number;
    activeSkills: number;
    sessionsSince: number;
    places: number;
    reviewsSince: number;
  }>;
  recentRides(limit: number): Promise<
    {
      id: string;
      driverId: string;
      driverName: string | null;
      fromLabel: string;
      toLabel: string;
      departAt: Date;
      seats: number;
      status: string;
      createdAt: Date;
    }[]
  >;
  recentSkills(limit: number): Promise<
    {
      id: string;
      userId: string;
      userName: string | null;
      title: string;
      exchange: string;
      status: string;
      createdAt: Date;
    }[]
  >;
  recentPlaces(limit: number): Promise<
    {
      id: string;
      name: string;
      kind: string;
      area: string | null;
      status: string;
      reviews: number;
      createdAt: Date;
    }[]
  >;
}
