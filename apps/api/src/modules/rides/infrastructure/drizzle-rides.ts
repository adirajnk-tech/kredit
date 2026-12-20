import { and, between, count, desc, eq, gte, inArray, lt, ne } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { rideBookings, rides } from '../../../infrastructure/database/schema/index.js';
import type { RideRepository } from '../application/ports.js';
import type { Booking, BookingStatus, Ride, RideStatus, Settle, Vehicle } from '../domain/ride.js';

const toRide = (row: typeof rides.$inferSelect): Ride => ({
  ...row,
  vehicle: row.vehicle as Vehicle,
  status: row.status as RideStatus,
});
const toBooking = (row: typeof rideBookings.$inferSelect): Booking => ({
  ...row,
  settle: row.settle as Settle,
  status: row.status as BookingStatus,
});

export class DrizzleRideRepository implements RideRepository {
  constructor(private readonly db: Db) {}

  async create(ride: Parameters<RideRepository['create']>[0], now: Date) {
    const [row] = await this.db
      .insert(rides)
      .values({ ...ride, createdAt: now, updatedAt: now })
      .returning();
    return toRide(row!);
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(rides).where(eq(rides.id, id)).limit(1);
    return row ? toRide(row) : null;
  }

  async findByIdForUpdate(id: string) {
    const [row] = await this.db.select().from(rides).where(eq(rides.id, id)).limit(1).for('update');
    return row ? toRide(row) : null;
  }

  async update(id: string, patch: Parameters<RideRepository['update']>[1], now: Date) {
    const [row] = await this.db
      .update(rides)
      .set({ ...patch, updatedAt: now })
      .where(eq(rides.id, id))
      .returning();
    return toRide(row!);
  }

  async countByDriverBetween(driverId: string, from: Date, to: Date) {
    const [row] = await this.db
      .select({ n: count() })
      .from(rides)
      .where(
        and(
          eq(rides.driverId, driverId),
          ne(rides.status, 'cancelled'),
          gte(rides.departAt, from),
          lt(rides.departAt, to),
        ),
      );
    return Number(row?.n ?? 0);
  }

  async listOpenDeparting(input: Parameters<RideRepository['listOpenDeparting']>[0]) {
    const rows = await this.db
      .select()
      .from(rides)
      .where(
        and(
          eq(rides.status, 'open'),
          between(rides.departAt, input.from, input.to),
          between(rides.fromLat, input.box.minLat, input.box.maxLat),
          between(rides.fromLng, input.box.minLng, input.box.maxLng),
        ),
      )
      .limit(input.limit);
    return rows.map(toRide);
  }

  async listByDriver(driverId: string, limit: number) {
    const rows = await this.db
      .select()
      .from(rides)
      .where(eq(rides.driverId, driverId))
      .orderBy(desc(rides.departAt))
      .limit(limit);
    return rows.map(toRide);
  }

  async listBookedBy(riderId: string, limit: number) {
    const ids = await this.db
      .select({ rideId: rideBookings.rideId })
      .from(rideBookings)
      .where(eq(rideBookings.riderId, riderId))
      .orderBy(desc(rideBookings.createdAt))
      .limit(limit);
    if (!ids.length) return [];
    const rows = await this.db
      .select()
      .from(rides)
      .where(
        inArray(
          rides.id,
          ids.map((i) => i.rideId),
        ),
      )
      .orderBy(desc(rides.departAt));
    return rows.map(toRide);
  }

  async createBooking(b: Parameters<RideRepository['createBooking']>[0], now: Date) {
    const [row] = await this.db
      .insert(rideBookings)
      .values({ ...b, createdAt: now, updatedAt: now })
      .returning();
    return toBooking(row!);
  }

  async findBooking(id: string) {
    const [row] = await this.db.select().from(rideBookings).where(eq(rideBookings.id, id)).limit(1);
    return row ? toBooking(row) : null;
  }

  async findBookingFor(rideId: string, riderId: string) {
    const [row] = await this.db
      .select()
      .from(rideBookings)
      .where(and(eq(rideBookings.rideId, rideId), eq(rideBookings.riderId, riderId)))
      .limit(1);
    return row ? toBooking(row) : null;
  }

  async listBookings(rideId: string) {
    const rows = await this.db
      .select()
      .from(rideBookings)
      .where(eq(rideBookings.rideId, rideId))
      .orderBy(rideBookings.createdAt);
    return rows.map(toBooking);
  }

  async updateBooking(
    id: string,
    patch: Parameters<RideRepository['updateBooking']>[1],
    now: Date,
  ) {
    const [row] = await this.db
      .update(rideBookings)
      .set({ ...patch, updatedAt: now })
      .where(eq(rideBookings.id, id))
      .returning();
    return toBooking(row!);
  }

  async cancelOpenFor(userId: string, now: Date) {
    const open = await this.db
      .select({ id: rides.id })
      .from(rides)
      .where(and(eq(rides.driverId, userId), eq(rides.status, 'open')));
    const ids = open.map((r) => r.id);
    if (ids.length) {
      await this.db
        .update(rideBookings)
        .set({ status: 'cancelled', updatedAt: now })
        .where(
          and(
            inArray(rideBookings.rideId, ids),
            inArray(rideBookings.status, ['requested', 'accepted']),
          ),
        );
      await this.db
        .update(rides)
        .set({ status: 'cancelled', updatedAt: now })
        .where(inArray(rides.id, ids));
    }
    await this.db
      .update(rideBookings)
      .set({ status: 'cancelled', updatedAt: now })
      .where(
        and(
          eq(rideBookings.riderId, userId),
          inArray(rideBookings.status, ['requested', 'accepted']),
        ),
      );
  }
}
