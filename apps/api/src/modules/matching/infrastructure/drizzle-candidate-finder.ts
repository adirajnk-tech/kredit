import { and, arrayContains, between, count, eq, gte, inArray, isNotNull, ne } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import {
  contactHashes,
  karmaEvents,
  payments,
  ratings,
  users,
  workerProfiles,
} from '../../../infrastructure/database/schema/index.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { boundingBox, distanceMeters } from '../../../shared/domain/geo.js';
import { scoreFromLedger, windowStart } from '../../karma/domain/karma-engine.js';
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

    const [events, weekly, lifetime, mutual] = await Promise.all([
      this.db
        .select({
          userId: karmaEvents.userId,
          points: karmaEvents.points,
          createdAt: karmaEvents.createdAt,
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
    ]);

    const eventsByUser = new Map<string, { points: number; createdAt: Date }[]>();
    for (const e of events) {
      const list = eventsByUser.get(e.userId) ?? [];
      list.push(e);
      eventsByUser.set(e.userId, list);
    }
    const weeklyBy = new Map(weekly.map((w) => [w.userId, w.n]));
    const lifetimeBy = new Map(lifetime.map((w) => [w.userId, w.n]));
    const mutualSet = new Set(mutual.map((m) => m.userId));

    return nearby.map((c) => ({
      ...c,
      karmaScore: scoreFromLedger(eventsByUser.get(c.workerId) ?? [], query.now),
      paidJobsLast7d: weeklyBy.get(c.workerId) ?? 0,
      lifetimePaidJobs: lifetimeBy.get(c.workerId) ?? 0,
      hiredByContact: mutualSet.has(c.workerId),
    }));
  }
}
