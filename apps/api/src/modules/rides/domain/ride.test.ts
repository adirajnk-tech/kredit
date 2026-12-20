import { describe, expect, it } from 'vitest';
import { fuelCostPaise, sharePerRiderPaise, tripDistanceKm } from './ride.js';

describe('travel sharing cost split', () => {
  it('estimates road distance from two points', () => {
    // Panaji to Mapusa is about 10 km straight, about 13 km by road.
    const km = tripDistanceKm({ lat: 15.4909, lng: 73.8278 }, { lat: 15.5937, lng: 73.8142 });
    expect(km).toBeGreaterThan(12);
    expect(km).toBeLessThan(16);
  });

  it('computes fuel and splits it equally with the driver', () => {
    const total = fuelCostPaise(30, 15, 9_700); // 2 litres
    expect(total).toBe(19_400);
    expect(sharePerRiderPaise(total, 1)).toBe(9_700);
    expect(sharePerRiderPaise(total, 3)).toBe(4_900); // 48.50 rounds up to 49
    expect(sharePerRiderPaise(total, 0)).toBe(0);
  });
});
