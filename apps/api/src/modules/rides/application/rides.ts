import type { Actor, AppContext } from '../../../application/context.js';
import { DAY_MS } from '../../../shared/domain/clock.js';
import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { boundingBox, distanceMeters, type GeoPoint } from '../../../shared/domain/geo.js';
import { newId } from '../../../shared/security/crypto.js';
import { awardCommunityKarma } from '../../karma/application/karma.js';
import { notifyAfterCommit } from '../../notifications/application/notify.js';
import { assertActive, assertAdult } from '../../users/domain/user.js';
import { badgesForUser, badgesForUsers } from '../../verification/application/verification.js';
import { isVerifiedWorker } from '../../verification/domain/verification.js';
import {
  type Booking,
  clamp,
  fuelCostPaise,
  RIDE_POLICY,
  type Ride,
  ridePoint,
  type Settle,
  sharePerRiderPaise,
  tripDistanceKm,
  type Vehicle,
} from '../domain/ride.js';

export interface OfferRideInput {
  vehicle: Vehicle;
  from: GeoPoint & { label: string };
  to: GeoPoint & { label: string };
  departAt: Date;
  seats: number;
  mileageKmpl?: number;
  fuelPricePaise?: number;
  note?: string | null;
}

async function requireActiveAdult(ctx: AppContext, userId: string) {
  const user = await ctx.repos.users.findById(userId);
  if (!user) throw new NotFoundError('User', userId);
  assertActive(user);
  assertAdult(user);
  return user;
}

/** Start of the IST day containing `at` (Goa runs on IST, UTC+5:30). */
function istDayStart(at: Date): Date {
  const offset = 330 * 60_000;
  const local = at.getTime() + offset;
  return new Date(local - (local % DAY_MS) - offset);
}

export async function offerRide(ctx: AppContext, actor: Actor, input: OfferRideInput) {
  const now = ctx.clock.now();
  await requireActiveAdult(ctx, actor.userId);
  // Drivers carry strangers, so they need at least one check beyond a phone number.
  const { badges } = await badgesForUser(ctx.repos, actor.userId, now);
  if (!isVerifiedWorker(badges)) {
    throw new BusinessRuleError(
      'verification_required',
      'Get verified (a selfie is enough) before offering rides',
    );
  }
  if (input.departAt.getTime() < now.getTime() - 5 * 60_000) {
    throw new ValidationError('Departure must be in the future', { field: 'departAt' });
  }
  if (input.departAt.getTime() > now.getTime() + 7 * DAY_MS) {
    throw new ValidationError('Rides can be offered up to 7 days ahead', { field: 'departAt' });
  }
  const maxSeats = RIDE_POLICY.maxSeats[input.vehicle];
  if (input.seats < 1 || input.seats > maxSeats) {
    throw new ValidationError(`A ${input.vehicle} can take 1 to ${maxSeats} people`, {
      field: 'seats',
    });
  }
  const distanceKm = tripDistanceKm(input.from, input.to);
  if (distanceKm < 1)
    throw new ValidationError('Start and end are the same place', { field: 'to' });
  if (distanceKm > RIDE_POLICY.maxDistanceKm) {
    throw new ValidationError(`Rides can be up to ${RIDE_POLICY.maxDistanceKm} km`, {
      field: 'to',
    });
  }
  const dayStart = istDayStart(input.departAt);
  const trips = await ctx.repos.rides.countByDriverBetween(
    actor.userId,
    dayStart,
    new Date(dayStart.getTime() + DAY_MS),
  );
  if (trips >= RIDE_POLICY.maxTripsPerDriverPerDay) {
    throw new BusinessRuleError(
      'ride_limit',
      `You can share up to ${RIDE_POLICY.maxTripsPerDriverPerDay} trips a day. KREDIT rides are for sharing a trip you are already making.`,
    );
  }
  const mileageKmpl = clamp(
    input.mileageKmpl ?? RIDE_POLICY.defaultMileageKmpl[input.vehicle],
    RIDE_POLICY.mileageRange[input.vehicle],
  );
  const fuelPricePaise = clamp(
    input.fuelPricePaise ?? RIDE_POLICY.defaultFuelPricePaise,
    RIDE_POLICY.fuelPriceRange,
  );
  const ride = await ctx.repos.rides.create(
    {
      id: newId(),
      driverId: actor.userId,
      vehicle: input.vehicle,
      fromLat: input.from.lat,
      fromLng: input.from.lng,
      fromLabel: input.from.label.trim(),
      toLat: input.to.lat,
      toLng: input.to.lng,
      toLabel: input.to.label.trim(),
      departAt: input.departAt,
      seats: input.seats,
      distanceKm,
      mileageKmpl,
      fuelPricePaise,
      fuelCostPaise: fuelCostPaise(distanceKm, mileageKmpl, fuelPricePaise),
      note: input.note?.trim() || null,
    },
    now,
  );
  return presentRide(ride);
}

/** What anyone may see about a ride: the cost split, never the driver's phone. */
export function presentRide(r: Ride) {
  const full = r.seatsTaken >= r.seats;
  return {
    id: r.id,
    driverId: r.driverId,
    vehicle: r.vehicle,
    from: { lat: r.fromLat, lng: r.fromLng, label: r.fromLabel },
    to: { lat: r.toLat, lng: r.toLng, label: r.toLabel },
    departAt: r.departAt,
    seats: r.seats,
    seatsLeft: Math.max(0, r.seats - r.seatsTaken),
    distanceKm: r.distanceKm,
    fuel: {
      totalPaise: r.fuelCostPaise,
      mileageKmpl: r.mileageKmpl,
      pricePerLitrePaise: r.fuelPricePaise,
      /** Each person's share if the ride fills up, and if only one person joins. */
      sharePaiseIfFull: sharePerRiderPaise(r.fuelCostPaise, r.seats),
      sharePaiseIfOne: sharePerRiderPaise(r.fuelCostPaise, 1),
    },
    note: r.note,
    status: full && r.status === 'open' ? ('full' as const) : r.status,
  };
}

export async function searchRides(
  ctx: AppContext,
  actor: Actor,
  query: { from: GeoPoint; to: GeoPoint; date?: Date },
) {
  const now = ctx.clock.now();
  const start = query.date && query.date > now ? query.date : now;
  const until = new Date(start.getTime() + (query.date ? DAY_MS : 2 * DAY_MS));
  const rows = await ctx.repos.rides.listOpenDeparting({
    from: new Date(start.getTime() - RIDE_POLICY.bookingClosesAfterDepartMs),
    to: until,
    box: boundingBox(query.from, RIDE_POLICY.matchRadiusMeters),
    limit: 100,
  });
  const matches = rows
    .filter(
      (r) =>
        r.driverId !== actor.userId &&
        r.seatsTaken < r.seats &&
        distanceMeters(query.from, ridePoint.from(r)) <= RIDE_POLICY.matchRadiusMeters &&
        distanceMeters(query.to, ridePoint.to(r)) <= RIDE_POLICY.matchRadiusMeters,
    )
    .sort((a, b) => a.departAt.getTime() - b.departAt.getTime())
    .slice(0, 30);
  return withDrivers(ctx, matches, now);
}

async function withDrivers(ctx: AppContext, rides: Ride[], now: Date) {
  const driverIds = [...new Set(rides.map((r) => r.driverId))];
  const [drivers, verification] = await Promise.all([
    Promise.all(driverIds.map((id) => ctx.repos.users.findById(id))),
    badgesForUsers(ctx.repos, driverIds, now),
  ]);
  const byId = new Map(drivers.filter((d) => d !== null).map((d) => [d.id, d]));
  return rides.map((r) => ({
    ...presentRide(r),
    driver: {
      id: r.driverId,
      displayName: byId.get(r.driverId)?.displayName ?? null,
      badges: verification.get(r.driverId)?.badges ?? [],
    },
  }));
}

async function loadRide(ctx: AppContext, id: string) {
  const ride = await ctx.repos.rides.findById(id);
  if (!ride) throw new NotFoundError('Ride', id);
  return ride;
}

export async function getRide(ctx: AppContext, actor: Actor, id: string) {
  const ride = await loadRide(ctx, id);
  const [withDriver] = await withDrivers(ctx, [ride], ctx.clock.now());
  const bookings = await ctx.repos.rides.listBookings(id);
  const isDriver = ride.driverId === actor.userId;
  const mine = bookings.find((b) => b.riderId === actor.userId) ?? null;
  const riders = isDriver
    ? await Promise.all(
        bookings
          .filter((b) => b.status !== 'cancelled')
          .map(async (b) => {
            const rider = await ctx.repos.users.findById(b.riderId);
            return {
              ...presentBooking(b),
              rider: {
                id: b.riderId,
                displayName: rider?.displayName ?? null,
                // Numbers are shared only once the driver has accepted the seat.
                phone: confirmed(b) ? (rider?.phoneE164 ?? null) : null,
              },
            };
          }),
      )
    : null;
  let payTo: { upiVpa: string; name: string | null; upiLink: string } | null = null;
  if (mine && mine.settle === 'upi' && mine.status === 'completed' && mine.sharePaise) {
    const profile = await ctx.repos.workerProfiles.findByUserId(ride.driverId);
    if (profile?.upiVpa) {
      const name = withDriver!.driver.displayName;
      payTo = {
        upiVpa: profile.upiVpa,
        name,
        upiLink: `upi://pay?pa=${encodeURIComponent(profile.upiVpa)}&pn=${encodeURIComponent(name ?? '')}&am=${(mine.sharePaise / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent('KREDIT ride fuel share')}`,
      };
    }
  }
  const driverPhone =
    mine && confirmed(mine)
      ? ((await ctx.repos.users.findById(ride.driverId))?.phoneE164 ?? null)
      : null;
  return {
    ride: withDriver!,
    driverPhone,
    viewerRole: isDriver ? ('driver' as const) : mine ? ('rider' as const) : ('viewer' as const),
    myBooking: mine ? presentBooking(mine) : null,
    riders,
    payTo,
  };
}

const confirmed = (b: Booking) => b.status === 'accepted' || b.status === 'completed';

const presentBooking = (b: Booking) => ({
  id: b.id,
  rideId: b.rideId,
  settle: b.settle,
  status: b.status,
  sharePaise: b.sharePaise,
  createdAt: b.createdAt,
});

export async function listMyRides(ctx: AppContext, actor: Actor) {
  const now = ctx.clock.now();
  const [driving, riding] = await Promise.all([
    ctx.repos.rides.listByDriver(actor.userId, 30),
    ctx.repos.rides.listBookedBy(actor.userId, 30),
  ]);
  return {
    driving: await withDrivers(ctx, driving, now),
    riding: await withDrivers(ctx, riding, now),
  };
}

export async function requestSeat(ctx: AppContext, actor: Actor, rideId: string, settle: Settle) {
  const now = ctx.clock.now();
  await requireActiveAdult(ctx, actor.userId);
  const ride = await loadRide(ctx, rideId);
  if (ride.driverId === actor.userId)
    throw new BusinessRuleError('own_ride', 'This is your own ride');
  if (ride.status !== 'open' || ride.seatsTaken >= ride.seats) {
    throw new BusinessRuleError('ride_closed', 'This ride has no free seats');
  }
  if (now.getTime() > ride.departAt.getTime() + RIDE_POLICY.bookingClosesAfterDepartMs) {
    throw new BusinessRuleError('ride_closed', 'This ride has already left');
  }
  const existing = await ctx.repos.rides.findBookingFor(rideId, actor.userId);
  if (existing && existing.status !== 'cancelled' && existing.status !== 'declined') {
    throw new ConflictError('You already asked for a seat');
  }
  const booking = existing
    ? await ctx.repos.rides.updateBooking(existing.id, { status: 'requested', settle }, now)
    : await ctx.repos.rides.createBooking(
        { id: newId(), rideId, riderId: actor.userId, settle },
        now,
      );
  notifyAfterCommit(ctx, [ride.driverId], {
    title: 'Someone wants to share your ride',
    body: `${ride.fromLabel} → ${ride.toLabel}. Open KREDIT to accept.`,
    data: { type: 'ride_request', rideId },
  });
  return presentBooking(booking);
}

export async function respondToSeat(
  ctx: AppContext,
  actor: Actor,
  rideId: string,
  bookingId: string,
  accept: boolean,
) {
  const now = ctx.clock.now();
  const booking = await ctx.uow.run(async (repos) => {
    const ride = await repos.rides.findByIdForUpdate(rideId);
    if (!ride || ride.driverId !== actor.userId) throw new NotFoundError('Ride', rideId);
    const b = await repos.rides.findBooking(bookingId);
    if (!b || b.rideId !== rideId) throw new NotFoundError('Booking', bookingId);
    if (b.status !== 'requested') throw new BusinessRuleError('booking_state', 'Already answered');
    if (!accept) return repos.rides.updateBooking(b.id, { status: 'declined' }, now);
    if (ride.status !== 'open' || ride.seatsTaken >= ride.seats) {
      throw new BusinessRuleError('ride_full', 'No seats left');
    }
    await repos.rides.update(ride.id, { seatsTaken: ride.seatsTaken + 1 }, now);
    return repos.rides.updateBooking(b.id, { status: 'accepted' }, now);
  });
  notifyAfterCommit(ctx, [booking.riderId], {
    title: accept ? 'Your seat is confirmed 🚗' : 'The driver could not take you',
    body: accept ? 'Be at the pickup point on time.' : 'Try another ride on the same route.',
    data: { type: 'ride_booking', rideId },
  });
  return presentBooking(booking);
}

/** A rider cancels their seat, or the driver removes a rider. */
export async function cancelSeat(ctx: AppContext, actor: Actor, rideId: string, bookingId: string) {
  const now = ctx.clock.now();
  return ctx.uow.run(async (repos) => {
    const ride = await repos.rides.findByIdForUpdate(rideId);
    if (!ride) throw new NotFoundError('Ride', rideId);
    const b = await repos.rides.findBooking(bookingId);
    if (!b || b.rideId !== rideId) throw new NotFoundError('Booking', bookingId);
    if (b.riderId !== actor.userId && ride.driverId !== actor.userId) {
      throw new NotFoundError('Booking', bookingId);
    }
    if (b.status !== 'requested' && b.status !== 'accepted') {
      throw new BusinessRuleError('booking_state', 'This seat is not active');
    }
    if (b.status === 'accepted') {
      await repos.rides.update(ride.id, { seatsTaken: Math.max(0, ride.seatsTaken - 1) }, now);
    }
    return presentBooking(await repos.rides.updateBooking(b.id, { status: 'cancelled' }, now));
  });
}

export async function cancelRide(ctx: AppContext, actor: Actor, rideId: string) {
  const now = ctx.clock.now();
  const ride = await loadRide(ctx, rideId);
  if (ride.driverId !== actor.userId) throw new ForbiddenError('Only the driver can cancel');
  if (ride.status !== 'open')
    throw new BusinessRuleError('ride_closed', 'This ride is already closed');
  const bookings = await ctx.repos.rides.listBookings(rideId);
  await ctx.uow.run(async (repos) => {
    for (const b of bookings) {
      if (b.status === 'requested' || b.status === 'accepted') {
        await repos.rides.updateBooking(b.id, { status: 'cancelled' }, now);
      }
    }
    await repos.rides.update(rideId, { status: 'cancelled' }, now);
  });
  notifyAfterCommit(
    ctx,
    bookings.filter((b) => b.status === 'accepted').map((b) => b.riderId),
    {
      title: 'Ride cancelled',
      body: `${ride.fromLabel} → ${ride.toLabel} was cancelled by the driver.`,
      data: { type: 'ride_cancelled', rideId },
    },
  );
}

/**
 * The rider confirms they arrived. The fuel share is fixed now (split between everyone who rode),
 * and a "Karma ride" gives the driver a little capped Karma instead of money.
 */
export async function confirmArrival(ctx: AppContext, actor: Actor, rideId: string) {
  const now = ctx.clock.now();
  const ride = await loadRide(ctx, rideId);
  if (now < ride.departAt) throw new BusinessRuleError('too_early', 'Confirm after the ride');
  const result = await ctx.uow.run(async (repos) => {
    const b = await repos.rides.findBookingFor(rideId, actor.userId);
    if (!b || b.status !== 'accepted') {
      throw new BusinessRuleError('booking_state', 'You do not have a confirmed seat on this ride');
    }
    const riders = (await repos.rides.listBookings(rideId)).filter(
      (x) => x.status === 'accepted' || x.status === 'completed',
    ).length;
    const share = sharePerRiderPaise(ride.fuelCostPaise, riders);
    const updated = await repos.rides.updateBooking(
      b.id,
      { status: 'completed', sharePaise: b.settle === 'upi' ? share : 0 },
      now,
    );
    let karma = 0;
    if (b.settle === 'karma') {
      // Karma is never paid by the rider: the driver earns a little for helping, capped.
      const sharedDevice = await repos.devices.shareDevice(actor.userId, ride.driverId);
      if (!sharedDevice) {
        karma = await awardCommunityKarma(repos, {
          userId: ride.driverId,
          source: 'ride',
          sourceId: b.id,
          points: RIDE_POLICY.karmaPerRider,
          capPer30Days: RIDE_POLICY.maxRideKarmaPer30Days,
          reason: `Shared a ride: ${ride.fromLabel} → ${ride.toLabel}`,
          now,
        });
      }
    }
    if (ride.status === 'open')
      await repos.rides.update(ride.id, { status: 'completed', completedAt: now }, now);
    return { booking: presentBooking(updated), driverKarma: karma };
  });
  return { ...result, ...(await getRide(ctx, actor, rideId)) };
}
