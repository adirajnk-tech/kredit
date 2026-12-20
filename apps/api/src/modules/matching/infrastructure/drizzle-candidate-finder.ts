import {
  and,
  arrayContains,
  between,
  count,
  eq,
  gte,
  inArray,
  isNotNull,
  ne,
  sql,
} from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import {
  contactHashes,
  flags,
  karmaEvents,
  payments,
  ratings,
  taskOffers,
  users,
  workerProfiles,
} from '../../../infrastructure/database/schema/index.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { boundingBox, distanceMeters } from '../../../shared/domain/geo.js';
import { scoreFromLedger, windowStart } from '../../karma/domain/karma-engine.js';
import { riskScore, riskTier, type Severity } from '../../trust-safety/domain/risk-rules.js';
import type { CandidateFinder, CandidateQuery } from '../application/ports.js';
import type { Candidate } from '../domain/ranking.js';

/**
 * Finds eligible workers with a bounding-box prefilter in SQL and exact haversine distance in
 * code. Works on any Postgres; switch to PostGIS when worker counts reach tens of thousands.
 */
export class DrizzleCandidateFinder implements CandidateFinder {
  constructor(private readonly db: Db) {}

  async find(query: CandidateQuery): Promise<Candidate[]> {
    const box = boundingBox({ lat: query.lat, lng: query.lng }, query.maxRadiusMeters);
    const rows = await this.db
      .select({
        workerId: workerProfiles.userId,
        lat: workerProfiles.lat,
        lng: workerProfiles.lng,
        radiusKm: workerProfiles.radiusKm,
      })
      .from(workerProfiles)
      .innerJoin(users, eq(users.id, workerProfiles.userId))
      .where(
        and(
          eq(workerProfiles.isAvailable, true),
          arrayContains(workerProfiles.skills, [query.categorySlug]),
          isNotNull(workerProfiles.lat),
          between(workerProfiles.lat, box.minLat, box.maxLat),
          between(workerProfiles.lng, box.minLng, box.maxLng),
          eq(users.status, 'active'),
          eq(users.karmaFrozen, false),
          ne(users.id, query.customerId),
        ),
      )
      .limit(query.limit * 5);

    const nearby = rows
      .map((r) => ({
        workerId: r.workerId,
        distanceMeters: distanceMeters(
          { lat: query.lat, lng: query.lng },
          { lat: r.lat!, lng: r.lng! },
        ),
        radiusMeters: Math.min(r.radiusKm * 1000, query.maxRadiusMeters),
      }))
      .filter((c) => c.distanceMeters <= c.radiusMeters);
    if (nearby.length === 0) return [];

    const ids = nearby.map((c) => c.workerId);
    const since30 = windowStart(query.now);
    const since7 = new Date(query.now.getTime() - 7 * DAY_MS);

    const [events, weekly, lifetime, mutual, ratingRows, offerRows, flagRows] = await Promise.all([
      this.db
        .select({
          userId: karmaEvents.userId,
          points: karmaEvents.points,
          createdAt: karmaEvents.createdAt,
          source: karmaEvents.source,
        })
        .from(karmaEvents)
        .where(and(inArray(karmaEvents.userId, ids), gte(karmaEvents.createdAt, since30))),
      this.db
        .select({ userId: payments.payeeId, n: count() })
        .from(payments)
        .where(
          and(
            inArray(payments.payeeId, ids),
            eq(payments.status, 'confirmed'),
            gte(payments.confirmedAt, since7),
          ),
        )
        .groupBy(payments.payeeId),
      this.db
        .select({ userId: payments.payeeId, n: count() })
        .from(payments)
        .where(and(inArray(payments.payeeId, ids), eq(payments.status, 'confirmed')))
        .groupBy(payments.payeeId),
      this.db
        .selectDistinct({ userId: ratings.rateeId })
        .from(ratings)
        .innerJoin(users, eq(users.id, ratings.raterId))
        .where(
          and(
            inArray(ratings.rateeId, ids),
            eq(ratings.direction, 'customer_to_worker'),
            gte(ratings.stars, 4),
            inArray(
              users.phoneHash,
              this.db
                .select({ h: contactHashes.phoneHash })
                .from(contactHashes)
                .where(eq(contactHashes.ownerId, query.customerId)),
            ),
          ),
        ),
      this.db
        .select({
          userId: ratings.rateeId,
          good: sql<number>`count(*) filter (where ${ratings.stars} >= 4)::int`,
          poor: sql<number>`count(*) filter (where ${ratings.stars} <= 3)::int`,
        })
        .from(ratings)
        .where(and(inArray(ratings.rateeId, ids), eq(ratings.direction, 'customer_to_worker')))
        .groupBy(ratings.rateeId),
      this.db
        .select({
          userId: taskOffers.workerId,
          accepted: sql<number>`count(*) filter (where ${taskOffers.status} = 'accepted')::int`,
          missed: sql<number>`count(*) filter (where ${taskOffers.status} in ('declined','expired'))::int`,
        })
        .from(taskOffers)
        .where(inArray(taskOffers.workerId, ids))
        .groupBy(taskOffers.workerId),
      this.db
        .select({ userId: flags.userId, severity: flags.severity })
        .from(flags)
        .where(and(inArray(flags.userId, ids), eq(flags.status, 'open'))),
    ]);

    const eventsByUser = new Map<string, { points: number; createdAt: Date; source: string }[]>();
    for (const e of events) {
      const list = eventsByUser.get(e.userId) ?? [];
      list.push(e);
      eventsByUser.set(e.userId, list);
    }
    const weeklyBy = new Map(weekly.map((w) => [w.userId, w.n]));
    const lifetimeBy = new Map(lifetime.map((w) => [w.userId, w.n]));
    const mutualSet = new Set(mutual.map((m) => m.userId));

    const ratingsBy = new Map(ratingRows.map((r) => [r.userId, r]));
    const offersBy = new Map(offerRows.map((r) => [r.userId, r]));
    const severitiesBy = new Map<string, Severity[]>();
    for (const f of flagRows) {
      severitiesBy.set(f.userId, [...(severitiesBy.get(f.userId) ?? []), f.severity as Severity]);
    }

    return nearby.map((c) => {
      const workerEvents = eventsByUser.get(c.workerId) ?? [];
      return {
        ...c,
        karmaScore: scoreFromLedger(workerEvents, query.now),
        paidJobsLast7d: weeklyBy.get(c.workerId) ?? 0,
        lifetimePaidJobs: lifetimeBy.get(c.workerId) ?? 0,
        hiredByContact: mutualSet.has(c.workerId),
        goodRatings: Number(ratingsBy.get(c.workerId)?.good ?? 0),
        poorRatings: Number(ratingsBy.get(c.workerId)?.poor ?? 0),
        offersAccepted: Number(offersBy.get(c.workerId)?.accepted ?? 0),
        offersMissed: Number(offersBy.get(c.workerId)?.missed ?? 0),
        jobsCompleted: lifetimeBy.get(c.workerId) ?? 0,
        jobsFailed: workerEvents.filter(
          (e) => e.source === 'no_show' || (e.source === 'dispute' && e.points < 0),
        ).length,
        riskTier: riskTier(riskScore(severitiesBy.get(c.workerId) ?? [])),
      };
    });
  }
}
