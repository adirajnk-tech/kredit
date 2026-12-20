import { and, between, count, desc, eq, gte, inArray } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { placeReviews, places } from '../../../infrastructure/database/schema/index.js';
import type { PlaceRepository } from '../application/ports.js';
import type { Perspective, Place, PlaceKind, PlaceReview } from '../domain/place.js';

const toPlace = (row: typeof places.$inferSelect): Place => ({
  id: row.id,
  name: row.name,
  kind: row.kind as PlaceKind,
  area: row.area,
  lat: row.lat,
  lng: row.lng,
  addedBy: row.addedBy,
  status: row.status as Place['status'],
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});
const toReview = (row: typeof placeReviews.$inferSelect): PlaceReview => ({
  ...row,
  perspective: row.perspective as Perspective,
});

export class DrizzlePlaceRepository implements PlaceRepository {
  constructor(private readonly db: Db) {}

  async create(p: Parameters<PlaceRepository['create']>[0], now: Date) {
    const [row] = await this.db
      .insert(places)
      .values({ ...p, createdAt: now, updatedAt: now })
      .returning();
    return toPlace(row!);
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(places).where(eq(places.id, id)).limit(1);
    return row ? toPlace(row) : null;
  }

  async setStatus(id: string, status: Place['status'], staffId: string | null, now: Date) {
    const [row] = await this.db
      .update(places)
      .set({ status, hiddenBy: staffId, updatedAt: now })
      .where(eq(places.id, id))
      .returning();
    return toPlace(row!);
  }

  async listActiveIn(box: Parameters<PlaceRepository['listActiveIn']>[0], limit: number) {
    const rows = await this.db
      .select()
      .from(places)
      .where(
        and(
          eq(places.status, 'active'),
          between(places.lat, box.minLat, box.maxLat),
          between(places.lng, box.minLng, box.maxLng),
        ),
      )
      .limit(limit);
    return rows.map(toPlace);
  }

  async upsertReview(r: Parameters<PlaceRepository['upsertReview']>[0], now: Date) {
    const [row] = await this.db
      .insert(placeReviews)
      .values({ ...r, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: [placeReviews.placeId, placeReviews.userId, placeReviews.perspective],
        set: {
          stars: r.stars,
          tags: r.tags,
          comment: r.comment,
          verifiedVisit: r.verifiedVisit,
          updatedAt: now,
        },
      })
      .returning();
    return toReview(row!);
  }

  async listReviews(placeIds: string[]) {
    if (!placeIds.length) return [];
    const rows = await this.db
      .select()
      .from(placeReviews)
      .where(inArray(placeReviews.placeId, placeIds))
      .orderBy(desc(placeReviews.updatedAt));
    return rows.map(toReview);
  }

  async countReviewsBySince(userId: string, since: Date) {
    const [row] = await this.db
      .select({ n: count() })
      .from(placeReviews)
      .where(and(eq(placeReviews.userId, userId), gte(placeReviews.updatedAt, since)));
    return Number(row?.n ?? 0);
  }

  async findReview(placeId: string, userId: string, perspective: Perspective) {
    const [row] = await this.db
      .select()
      .from(placeReviews)
      .where(
        and(
          eq(placeReviews.placeId, placeId),
          eq(placeReviews.userId, userId),
          eq(placeReviews.perspective, perspective),
        ),
      )
      .limit(1);
    return row ? toReview(row) : null;
  }

  async listReviewsBy(userId: string) {
    const rows = await this.db
      .select()
      .from(placeReviews)
      .where(eq(placeReviews.userId, userId))
      .orderBy(desc(placeReviews.updatedAt));
    return rows.map(toReview);
  }

  async deleteReviewsBy(userId: string) {
    await this.db.delete(placeReviews).where(eq(placeReviews.userId, userId));
  }

  async findReviewById(id: string) {
    const [row] = await this.db.select().from(placeReviews).where(eq(placeReviews.id, id)).limit(1);
    return row ? toReview(row) : null;
  }

  async deleteReview(id: string) {
    await this.db.delete(placeReviews).where(eq(placeReviews.id, id));
  }
}
