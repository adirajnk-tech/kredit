import type { Booking, BookingStatus, Ride, RideStatus } from '../domain/ride.js';

export interface RideRepository {
  create(
    ride: Omit<Ride, 'seatsTaken' | 'status' | 'completedAt' | 'createdAt' | 'updatedAt'>,
    now: Date,
  ): Promise<Ride>;
  findById(id: string): Promise<Ride | null>;
  findByIdForUpdate(id: string): Promise<Ride | null>;
  update(
    id: string,
    patch: Partial<Pick<Ride, 'seatsTaken' | 'status' | 'completedAt'>>,
    now: Date,
  ): Promise<Ride>;
  countByDriverBetween(driverId: string, from: Date, to: Date): Promise<number>;
  /** Open rides departing in [from, to] whose start lies in the bounding box. */
  listOpenDeparting(input: {
    from: Date;
    to: Date;
    box: { minLat: number; maxLat: number; minLng: number; maxLng: number };
    limit: number;
  }): Promise<Ride[]>;
  listByDriver(driverId: string, limit: number): Promise<Ride[]>;
  /** Right to erasure: cancel a deleted driver's open rides and the person's open seats. */
  cancelOpenFor(userId: string, now: Date): Promise<void>;
  listBookedBy(riderId: string, limit: number): Promise<Ride[]>;
  createBooking(
    b: Omit<Booking, 'status' | 'sharePaise' | 'createdAt' | 'updatedAt'>,
    now: Date,
  ): Promise<Booking>;
  findBooking(id: string): Promise<Booking | null>;
  findBookingFor(rideId: string, riderId: string): Promise<Booking | null>;
  listBookings(rideId: string): Promise<Booking[]>;
  updateBooking(
    id: string,
    patch: { status?: BookingStatus; sharePaise?: number | null; settle?: Booking['settle'] },
    now: Date,
  ): Promise<Booking>;
}

export type { RideStatus };
