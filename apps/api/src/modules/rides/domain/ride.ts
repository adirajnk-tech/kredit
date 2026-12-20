import { distanceMeters, type GeoPoint } from '../../../shared/domain/geo.js';

export type Vehicle = 'car' | 'bike' | 'scooter';
export type RideStatus = 'open' | 'completed' | 'cancelled';
export type BookingStatus = 'requested' | 'accepted' | 'declined' | 'cancelled' | 'completed';
export type Settle = 'upi' | 'karma';

export interface Ride {
  id: string;
  driverId: string;
  vehicle: Vehicle;
  fromLat: number;
  fromLng: number;
  fromLabel: string;
  toLat: number;
  toLng: number;
  toLabel: string;
  departAt: Date;
  seats: number;
  seatsTaken: number;
  distanceKm: number;
  mileageKmpl: number;
  fuelPricePaise: number;
  fuelCostPaise: number;
  note: string | null;
  status: RideStatus;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Booking {
  id: string;
  rideId: string;
  riderId: string;
  settle: Settle;
  status: BookingStatus;
  sharePaise: number | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Travel sharing is cost-share only. A private vehicle may not carry passengers for hire without
 * a permit, so the price is never set by the driver: it is the fuel for the trip, split equally
 * between everyone in the vehicle, the driver included.
 */
export const RIDE_POLICY = {
  maxTripsPerDriverPerDay: 4,
  maxSeats: { car: 4, bike: 1, scooter: 1 } as Record<Vehicle, number>,
  /** Roads are longer than a straight line; 1.3 is typical for Goa's roads. */
  roadFactor: 1.3,
  maxDistanceKm: 150,
  defaultMileageKmpl: { car: 15, bike: 45, scooter: 45 } as Record<Vehicle, number>,
  mileageRange: { car: [8, 30], bike: [25, 90], scooter: [25, 90] } as Record<
    Vehicle,
    [number, number]
  >,
  /** Petrol in Goa, paise per litre. Drivers may adjust within the range. */
  defaultFuelPricePaise: 9_700,
  fuelPriceRange: [8_000, 12_000] as [number, number],
  /** A ride matches a search when both ends are this close. */
  matchRadiusMeters: 2_500,
  /** Bookings close this long after departure. */
  bookingClosesAfterDepartMs: 15 * 60_000,
  /** Karma a driver earns per rider on a free "Karma ride", capped per 30 days. */
  karmaPerRider: 3,
  maxRideKarmaPer30Days: 30,
} as const;

export function tripDistanceKm(from: GeoPoint, to: GeoPoint): number {
  return Math.round((distanceMeters(from, to) / 1000) * RIDE_POLICY.roadFactor * 10) / 10;
}

/** Fuel for the whole trip, in paise. */
export function fuelCostPaise(distanceKm: number, mileageKmpl: number, fuelPricePaise: number) {
  return Math.round((distanceKm / mileageKmpl) * fuelPricePaise);
}

/**
 * Each person's share when `riders` people ride with the driver. Rounded up to the next rupee so
 * UPI amounts stay simple; the driver pays the same share as everyone else.
 */
export function sharePerRiderPaise(totalPaise: number, riders: number): number {
  if (riders <= 0) return 0;
  return Math.ceil(totalPaise / (riders + 1) / 100) * 100;
}

export const clamp = (n: number, [min, max]: [number, number]) => Math.max(min, Math.min(max, n));

export const ridePoint = {
  from: (r: Ride): GeoPoint => ({ lat: r.fromLat, lng: r.fromLng }),
  to: (r: Ride): GeoPoint => ({ lat: r.toLat, lng: r.toLng }),
};
