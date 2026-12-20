import { and, asc, avg, count, eq, gt, gte, lt, min, sum } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import {
  karmaEvents,
  payments,
  ratings,
  tasks,
} from '../../../infrastructure/database/schema/index.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import type {
  KarmaEvent,
  KarmaRepository,
  KarmaSource,
  WorkerStats,
} from '../application/ports.js';

export class DrizzleKarmaRepository implements KarmaRepository {
  constructor(private readonly db: Db) {}

  async append(event: KarmaEvent) {
    await this.db.insert(karmaEvents).values(event);
  }

  async listSince(userId: string, since: Date) {
    const rows = await this.db
      .select()
      .from(karmaEvents)
      .where(and(eq(karmaEvents.userId, userId), gte(karmaEvents.createdAt, since)))
      .orderBy(asc(karmaEvents.createdAt));
    return rows.map((r) => ({ ...r, source: r.source as KarmaSource }));
  }

  async countJobEventsSince(userId: string, since: Date) {
    const [row] = await this.db
      .select({ n: count() })
      .from(karmaEvents)
      .where(
        and(
          eq(karmaEvents.userId, userId),
          eq(karmaEvents.source, 'job'),
          gt(karmaEvents.points, 0),
          gte(karmaEvents.createdAt, since),
        ),
      );
    return row?.n ?? 0;
  }

  async hasEventFor(userId: string, source: KarmaSource, sourceId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(karmaEvents)
      .where(
        and(
          eq(karmaEvents.userId, userId),
          eq(karmaEvents.source, source),
          eq(karmaEvents.sourceId, sourceId),
        ),
      );
    return (row?.n ?? 0) > 0;
  }

  async workerStats(userId: string, now: Date): Promise<WorkerStats> {
    const confirmed = and(eq(payments.payeeId, userId), eq(payments.status, 'confirmed'));
    const [[totals], [weekly], categoryRows, [ratingAgg], [disputes]] = await Promise.all([
      this.db
        .select({ n: count(), total: sum(payments.amountPaise), first: min(payments.confirmedAt) })
        .from(payments)
        .where(confirmed),
      this.db
        .select({ n: count() })
        .from(payments)
        .where(and(confirmed, gte(payments.confirmedAt, new Date(now.getTime() - 7 * DAY_MS)))),
      this.db
        .select({ slug: tasks.categorySlug, jobs: count() })
        .from(payments)
        .innerJoin(tasks, eq(tasks.id, payments.taskId))
        .where(confirmed)
        .groupBy(tasks.categorySlug),
      this.db
        .select({ avg: avg(ratings.stars), n: count() })
        .from(ratings)
        .where(and(eq(ratings.rateeId, userId), eq(ratings.direction, 'customer_to_worker'))),
      this.db
        .select({ n: count() })
        .from(karmaEvents)
        .where(
          and(
            eq(karmaEvents.userId, userId),
            eq(karmaEvents.source, 'dispute'),
            lt(karmaEvents.points, 0),
          ),
        ),
    ]);
    return {
      lifetimePaidJobs: totals?.n ?? 0,
      lifetimeEarnedPaise: Number(totals?.total ?? 0),
      paidJobsLast7d: weekly?.n ?? 0,
      firstJobAt: totals?.first ?? null,
      categories: categoryRows.sort((a, b) => b.jobs - a.jobs),
      averageStars: ratingAgg?.avg ? Math.round(Number(ratingAgg.avg) * 100) / 100 : null,
      ratingsCount: ratingAgg?.n ?? 0,
      disputesLost: disputes?.n ?? 0,
    };
  }
}
