import type { GeoPoint, Vehicle } from '@/api/types';
import { haversineKm } from './geo';

/**
 * Fuel cost-sharing for trips people are already making. Mirrors the server
 * (apps/api/src/modules/rides/domain/ride.ts): the app shows the same numbers the server will
 * use, so nobody is surprised. This is cost-sharing only, never a fare or a profit.
 */
export const RIDE_RULES = {
  maxSeats: { car: 4, bike: 1, scooter: 1 } as Record<Vehicle, number>,
  defaultMileageKmpl: { car: 15, bike: 45, scooter: 45 } as Record<Vehicle, number>,
  mileageRange: { car: [8, 30], bike: [25, 90], scooter: [25, 90] } as Record<
    Vehicle,
    [number, number]
  >,
  defaultFuelPricePaise: 9_700,
  fuelPriceRange: [8_000, 12_000] as [number, number],
  roadFactor: 1.3,
  maxDistanceKm: 150,
  maxTripsPerDay: 4,
};

export const VEHICLE_LABEL: Record<Vehicle, string> = {
  car: '🚗 Car',
  bike: '🏍️ Bike',
  scooter: '🛵 Scooter',
};

/** Road distance estimate: straight line × 1.3, to one decimal. */
export function tripDistanceKm(from: GeoPoint, to: GeoPoint): number {
  return Math.round(haversineKm(from, to) * RIDE_RULES.roadFactor * 10) / 10;
}

export function fuelCostPaise(distanceKm: number, mileageKmpl: number, fuelPricePaise: number) {
  return Math.round((distanceKm / mileageKmpl) * fuelPricePaise);
}

/** Each person's share when `riders` people ride with the driver (driver pays a share too). */
export function sharePerRiderPaise(totalPaise: number, riders: number): number {
  if (riders <= 0) return 0;
  return Math.ceil(totalPaise / (riders + 1) / 100) * 100;
}

export const clamp = (n: number, [min, max]: [number, number]) => Math.max(min, Math.min(max, n));
