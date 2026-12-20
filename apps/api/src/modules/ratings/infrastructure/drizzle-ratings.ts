import { asc, desc, eq } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { ratings } from '../../../infrastructure/database/schema/index.js';
import type { Rating, RatingDirection, RatingRepository } from '../application/ports.js';

const toRating = (row: typeof ratings.$inferSelect): Rating => ({
  ...row,
  direction: row.direction as RatingDirection,
});

export class DrizzleRatingRepository implements RatingRepository {
  constructor(private readonly db: Db) {}

  async create(rating: Rating) {
    const [row] = await this.db.insert(ratings).values(rating).returning();
    return toRating(row!);
  }

  async listForTask(taskId: string) {
    const rows = await this.db
      .select()
      .from(ratings)
      .where(eq(ratings.taskId, taskId))
      .orderBy(asc(ratings.createdAt));
    return rows.map(toRating);
  }

  async listReceived(userId: string, limit: number) {
    const rows = await this.db
      .select()
      .from(ratings)
      .where(eq(ratings.rateeId, userId))
      .orderBy(desc(ratings.createdAt))
      .limit(limit);
    return rows.map(toRating);
  }

  async recentStarsGiven(raterId: string, limit: number) {
    const rows = await this.db
      .select({ stars: ratings.stars })
      .from(ratings)
      .where(eq(ratings.raterId, raterId))
      .orderBy(desc(ratings.createdAt))
      .limit(limit);
    return rows.map((r) => r.stars);
  }
}
