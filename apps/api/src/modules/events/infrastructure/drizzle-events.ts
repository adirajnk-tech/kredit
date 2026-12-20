import { and, asc, between, count, desc, eq, gte, inArray } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { eventAttendance, events } from '../../../infrastructure/database/schema/index.js';
import { boundingBox, distanceMeters } from '../../../shared/domain/geo.js';
import type { EventRepository } from '../application/ports.js';
import type { CommunityEvent, EventStatus } from '../domain/event.js';

const toEvent = (row: typeof events.$inferSelect): CommunityEvent => ({
  ...row,
  status: row.status as EventStatus,
});

export class DrizzleEventRepository implements EventRepository {
  constructor(private readonly db: Db) {}

  async create(event: Parameters<EventRepository['create']>[0]) {
    const [row] = await this.db
      .insert(events)
      .values({ ...event, updatedAt: event.createdAt })
      .returning();
    return toEvent(row!);
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(events).where(eq(events.id, id)).limit(1);
    return row ? toEvent(row) : null;
  }

  async findByIdForUpdate(id: string) {
    const [row] = await this.db
      .select()
      .from(events)
      .where(eq(events.id, id))
      .limit(1)
      .for('update');
    return row ? toEvent(row) : null;
  }

  async setStatus(id: string, status: EventStatus, now: Date) {
    const [row] = await this.db
      .update(events)
      .set({ status, updatedAt: now, ...(status === 'completed' ? { completedAt: now } : {}) })
      .where(eq(events.id, id))
      .returning();
    return toEvent(row!);
  }

  async listUpcomingNear(input: Parameters<EventRepository['listUpcomingNear']>[0]) {
    const box = boundingBox(input, input.radiusMeters);
    const rows = await this.db
      .select()
      .from(events)
      .where(
        and(
          eq(events.status, 'scheduled'),
          gte(events.endsAt, input.from),
          between(events.lat, box.minLat, box.maxLat),
          between(events.lng, box.minLng, box.maxLng),
        ),
      )
      .orderBy(asc(events.startsAt))
      .limit(input.limit * 2);
    return rows
      .map(toEvent)
      .filter((e) => distanceMeters(input, e) <= input.radiusMeters)
      .slice(0, input.limit);
  }

  async listByLeader(leaderId: string, limit: number) {
    const rows = await this.db
      .select()
      .from(events)
      .where(eq(events.leaderId, leaderId))
      .orderBy(desc(events.startsAt))
      .limit(limit);
    return rows.map(toEvent);
  }

  listAttendance(eventId: string) {
    return this.db
      .select()
      .from(eventAttendance)
      .where(eq(eventAttendance.eventId, eventId))
      .orderBy(asc(eventAttendance.joinedAt));
  }

  async findAttendance(eventId: string, userId: string) {
    const [row] = await this.db
      .select()
      .from(eventAttendance)
      .where(and(eq(eventAttendance.eventId, eventId), eq(eventAttendance.userId, userId)))
      .limit(1);
    return row ?? null;
  }

  async countAttendees(eventId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(eventAttendance)
      .where(eq(eventAttendance.eventId, eventId));
    return row?.n ?? 0;
  }

  async join(attendance: Parameters<EventRepository['join']>[0]) {
    await this.db.insert(eventAttendance).values(attendance);
  }

  async leave(eventId: string, userId: string) {
    await this.db
      .delete(eventAttendance)
      .where(and(eq(eventAttendance.eventId, eventId), eq(eventAttendance.userId, userId)));
  }

  async updateAttendance(
    eventId: string,
    userId: string,
    patch: Parameters<EventRepository['updateAttendance']>[2],
  ) {
    await this.db
      .update(eventAttendance)
      .set(patch)
      .where(and(eq(eventAttendance.eventId, eventId), eq(eventAttendance.userId, userId)));
  }

  async listJoinedBy(userId: string, limit: number) {
    const ids = this.db
      .select({ id: eventAttendance.eventId })
      .from(eventAttendance)
      .where(eq(eventAttendance.userId, userId));
    const rows = await this.db
      .select()
      .from(events)
      .where(inArray(events.id, ids))
      .orderBy(desc(events.startsAt))
      .limit(limit);
    return rows.map(toEvent);
  }
}
