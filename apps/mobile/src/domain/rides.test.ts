import { describe, expect, it } from 'vitest';
import { fuelCostPaise, sharePerRiderPaise, tripDistanceKm } from './rides';

describe('ride cost sharing', () => {
  it('estimates road distance from two points', () => {
    const panaji = { lat: 15.4909, lng: 73.8278 };
    const mapusa = { lat: 15.5937, lng: 73.8142 };
    const km = tripDistanceKm(panaji, mapusa);
    expect(km).toBeGreaterThan(13);
    expect(km).toBeLessThan(17);
  });

  it('computes fuel from distance, mileage and price', () => {
    expect(fuelCostPaise(15, 15, 9_700)).toBe(9_700);
    expect(fuelCostPaise(30, 45, 9_000)).toBe(6_000);
  });

  it('splits between riders and the driver, rounding up to a rupee', () => {
    expect(sharePerRiderPaise(10_000, 1)).toBe(5_000);
    expect(sharePerRiderPaise(10_000, 2)).toBe(3_400);
    expect(sharePerRiderPaise(10_000, 0)).toBe(0);
  });
});
