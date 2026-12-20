import { and, count, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import {
  contentReports,
  placeReviews,
  places,
  rides,
  skillListings,
  skillSessions,
  users,
} from '../../../infrastructure/database/schema/index.js';
import type { CommunityAdminQueries, ReportRepository } from '../application/ports.js';
import type { ContentReport, ReportReason, ReportStatus, ReportTarget } from '../domain/report.js';

const toReport = (row: typeof contentReports.$inferSelect): ContentReport => ({
  id: row.id,
  reporterId: row.reporterId,
  targetType: row.targetType as ReportTarget,
  targetId: row.targetId,
  reason: row.reason as ReportReason,
  details: row.details,
  status: row.status as ReportStatus,
  resolvedBy: row.resolvedBy,
  resolvedAt: row.resolvedAt,
  resolution: row.resolution,
  createdAt: row.createdAt,
});

export class DrizzleReportRepository implements ReportRepository {
  constructor(private readonly db: Db) {}

  async create(r: Parameters<ReportRepository['create']>[0], now: Date) {
    const [row] = await this.db
      .insert(contentReports)
      .values({ ...r, createdAt: now, updatedAt: now })
      .onConflictDoNothing({
        target: [contentReports.reporterId, contentReports.targetType, contentReports.targetId],
      })
      .returning();
    return row ? toReport(row) : null;
  }

  async countByReporterSince(reporterId: string, since: Date) {
    const [row] = await this.db
      .select({ n: count() })
      .from(contentReports)
      .where(and(eq(contentReports.reporterId, reporterId), gte(contentReports.createdAt, since)));
    return Number(row?.n ?? 0);
  }

  async listOpen(limit: number) {
    const rows = await this.db
      .select()
      .from(contentReports)
      .where(eq(contentReports.status, 'open'))
      .orderBy(contentReports.createdAt)
      .limit(limit);
    return rows.map(toReport);
  }

  async countOpen() {
    const [row] = await this.db
      .select({ n: count() })
      .from(contentReports)
      .where(eq(contentReports.status, 'open'));
    return Number(row?.n ?? 0);
  }

  async listByReporter(reporterId: string) {
    const rows = await this.db
      .select()
      .from(contentReports)
      .where(eq(contentReports.reporterId, reporterId))
      .orderBy(desc(contentReports.createdAt))
      .limit(500);
    return rows.map(toReport);
  }

  async clearDetailsBy(reporterId: string, now: Date) {
    await this.db
      .update(contentReports)
      .set({ details: null, updatedAt: now })
      .where(eq(contentReports.reporterId, reporterId));
  }

  async resolveTarget(
    targetType: ReportTarget,
    targetId: string,
    input: { status: ReportStatus; staffId: string; resolution: string; now: Date },
  ) {
    const rows = await this.db
      .update(contentReports)
      .set({
        status: input.status,
        resolvedBy: input.staffId,
        resolvedAt: input.now,
        resolution: input.resolution,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(contentReports.targetType, targetType),
          eq(contentReports.targetId, targetId),
          eq(contentReports.status, 'open'),
        ),
      )
      .returning({ id: contentReports.id });
    return rows.length;
  }
}

export class DrizzleCommunityAdminQueries implements CommunityAdminQueries {
  constructor(private readonly db: Db) {}

  private async countWhere(
    table:
      | typeof rides
      | typeof skillListings
      | typeof skillSessions
      | typeof places
      | typeof placeReviews,
    where: ReturnType<typeof and> | undefined,
  ) {
    const [row] = await this.db.select({ n: count() }).from(table).where(where);
    return Number(row?.n ?? 0);
  }

  async overview(since: Date) {
    const [openRides, ridesSince, activeSkills, sessionsSince, placeCount, reviewsSince] =
      await Promise.all([
        this.countWhere(rides, eq(rides.status, 'open')),
        this.countWhere(rides, gte(rides.createdAt, since)),
        this.countWhere(skillListings, eq(skillListings.status, 'active')),
        this.countWhere(skillSessions, gte(skillSessions.createdAt, since)),
        this.countWhere(places, eq(places.status, 'active')),
        this.countWhere(placeReviews, gte(placeReviews.createdAt, since)),
      ]);
    return {
      openRides,
      ridesSince,
      activeSkills,
      sessionsSince,
      places: placeCount,
      reviewsSince,
    };
  }

  async recentRides(limit: number) {
    return this.db
      .select({
        id: rides.id,
        driverId: rides.driverId,
        driverName: users.displayName,
        fromLabel: rides.fromLabel,
        toLabel: rides.toLabel,
        departAt: rides.departAt,
        seats: rides.seats,
        status: rides.status,
        createdAt: rides.createdAt,
      })
      .from(rides)
      .innerJoin(users, eq(users.id, rides.driverId))
      .orderBy(desc(rides.createdAt))
      .limit(limit);
  }

  async recentSkills(limit: number) {
    return this.db
      .select({
        id: skillListings.id,
        userId: skillListings.userId,
        userName: users.displayName,
        title: skillListings.title,
        exchange: skillListings.exchange,
        status: skillListings.status,
        createdAt: skillListings.createdAt,
      })
      .from(skillListings)
      .innerJoin(users, eq(users.id, skillListings.userId))
      .orderBy(desc(skillListings.createdAt))
      .limit(limit);
  }

  async recentPlaces(limit: number) {
    const rows = await this.db
      .select({
        id: places.id,
        name: places.name,
        kind: places.kind,
        area: places.area,
        status: places.status,
        createdAt: places.createdAt,
        reviews: sql<number>`(select count(*) from ${placeReviews} where ${placeReviews.placeId} = ${places.id})`,
      })
      .from(places)
      .orderBy(desc(places.createdAt))
      .limit(limit);
    return rows.map((r) => ({ ...r, reviews: Number(r.reviews) }));
  }
}
