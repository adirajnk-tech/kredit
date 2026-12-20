import { and, between, count, desc, eq, inArray, ne, or } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { skillListings, skillSessions } from '../../../infrastructure/database/schema/index.js';
import type { SkillRepository } from '../application/ports.js';
import type {
  Exchange,
  ListingStatus,
  SessionExchange,
  SessionStatus,
  SkillListing,
  SkillSession,
} from '../domain/skill.js';

const toListing = (row: typeof skillListings.$inferSelect): SkillListing => ({
  ...row,
  exchange: row.exchange as Exchange,
  status: row.status as ListingStatus,
});
const toSession = (row: typeof skillSessions.$inferSelect): SkillSession => ({
  ...row,
  exchange: row.exchange as SessionExchange,
  status: row.status as SessionStatus,
});

export class DrizzleSkillRepository implements SkillRepository {
  constructor(private readonly db: Db) {}

  async createListing(l: Parameters<SkillRepository['createListing']>[0], now: Date) {
    const [row] = await this.db
      .insert(skillListings)
      .values({ ...l, createdAt: now, updatedAt: now })
      .returning();
    return toListing(row!);
  }

  async findListing(id: string) {
    const [row] = await this.db
      .select()
      .from(skillListings)
      .where(eq(skillListings.id, id))
      .limit(1);
    return row ? toListing(row) : null;
  }

  async updateListing(
    id: string,
    patch: Parameters<SkillRepository['updateListing']>[1],
    now: Date,
  ) {
    const [row] = await this.db
      .update(skillListings)
      .set({ ...patch, updatedAt: now })
      .where(eq(skillListings.id, id))
      .returning();
    return toListing(row!);
  }

  async countActiveListings(userId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(skillListings)
      .where(and(eq(skillListings.userId, userId), ne(skillListings.status, 'hidden')));
    return Number(row?.n ?? 0);
  }

  async listByUser(userId: string) {
    const rows = await this.db
      .select()
      .from(skillListings)
      .where(eq(skillListings.userId, userId))
      .orderBy(desc(skillListings.createdAt));
    return rows.map(toListing);
  }

  async listActive(input: Parameters<SkillRepository['listActive']>[0]) {
    const rows = await this.db
      .select()
      .from(skillListings)
      .where(
        and(
          eq(skillListings.status, 'active'),
          or(
            eq(skillListings.remote, true),
            and(
              between(skillListings.lat, input.box.minLat, input.box.maxLat),
              between(skillListings.lng, input.box.minLng, input.box.maxLng),
            ),
          ),
        ),
      )
      .orderBy(desc(skillListings.createdAt))
      .limit(input.limit);
    return rows.map(toListing);
  }

  async createSession(s: Parameters<SkillRepository['createSession']>[0], now: Date) {
    const [row] = await this.db
      .insert(skillSessions)
      .values({ ...s, createdAt: now, updatedAt: now })
      .returning();
    return toSession(row!);
  }

  async findSession(id: string) {
    const [row] = await this.db
      .select()
      .from(skillSessions)
      .where(eq(skillSessions.id, id))
      .limit(1);
    return row ? toSession(row) : null;
  }

  async updateSession(
    id: string,
    patch: Parameters<SkillRepository['updateSession']>[1],
    now: Date,
  ) {
    const [row] = await this.db
      .update(skillSessions)
      .set({ ...patch, updatedAt: now })
      .where(eq(skillSessions.id, id))
      .returning();
    return toSession(row!);
  }

  async listSessionsFor(userId: string, limit: number) {
    const rows = await this.db
      .select()
      .from(skillSessions)
      .where(or(eq(skillSessions.providerId, userId), eq(skillSessions.learnerId, userId)))
      .orderBy(desc(skillSessions.createdAt))
      .limit(limit);
    return rows.map(toSession);
  }

  async countOpenRequests(learnerId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(skillSessions)
      .where(
        and(
          eq(skillSessions.learnerId, learnerId),
          inArray(skillSessions.status, ['requested', 'accepted']),
        ),
      );
    return Number(row?.n ?? 0);
  }

  async lastKarmaSessionBetween(a: string, b: string) {
    const [row] = await this.db
      .select({ at: skillSessions.completedAt })
      .from(skillSessions)
      .where(
        and(
          eq(skillSessions.exchange, 'karma'),
          eq(skillSessions.status, 'completed'),
          or(
            and(eq(skillSessions.providerId, a), eq(skillSessions.learnerId, b)),
            and(eq(skillSessions.providerId, b), eq(skillSessions.learnerId, a)),
          ),
        ),
      )
      .orderBy(desc(skillSessions.completedAt))
      .limit(1);
    return row?.at ?? null;
  }

  async hideAllFor(userId: string, now: Date) {
    await this.db
      .update(skillListings)
      .set({ status: 'hidden', updatedAt: now })
      .where(eq(skillListings.userId, userId));
    await this.db
      .update(skillSessions)
      .set({ status: 'cancelled', updatedAt: now })
      .where(
        and(
          or(eq(skillSessions.providerId, userId), eq(skillSessions.learnerId, userId)),
          inArray(skillSessions.status, ['requested', 'accepted']),
        ),
      );
  }
}
