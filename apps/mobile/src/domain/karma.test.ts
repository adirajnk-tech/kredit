import { describe, expect, it } from 'vitest';
import { ageWeight, bandFor, jobPoints, nextBand, scoreFrom, valueWeight } from './karma';

describe('karma (mirrors the server policy)', () => {
  it('maps scores to bands at the documented thresholds', () => {
    expect([0, 99, 100, 299, 300, 599, 600, 1000].map(bandFor)).toEqual([
      'new',
      'new',
      'rising',
      'rising',
      'trusted',
      'trusted',
      'top',
      'top',
    ]);
  });

  it('tells how far the next band is', () => {
    expect(nextBand(178)).toEqual({ band: 'trusted', needed: 122 });
    expect(nextBand(600)).toBeNull();
  });

  it('gives nothing for tiny jobs and more for bigger ones', () => {
    expect(valueWeight(9_999)).toBe(0);
    expect(valueWeight(10_000)).toBe(0.6);
    expect(valueWeight(50_000)).toBe(1);
    expect(valueWeight(200_000)).toBe(1.2);
  });

  it('computes job points with rater and repeat weights', () => {
    expect(
      jobPoints({ stars: 5, amountPaise: 80_000, raterWeight: 1, previousPairJobs: 0 }).points,
    ).toBe(50);
    expect(
      jobPoints({ stars: 5, amountPaise: 80_000, raterWeight: 0.3, previousPairJobs: 0 }).points,
    ).toBe(15);
    expect(
      jobPoints({ stars: 5, amountPaise: 80_000, raterWeight: 1, previousPairJobs: 1 }).points,
    ).toBe(25);
    expect(
      jobPoints({ stars: 5, amountPaise: 80_000, raterWeight: 1, previousPairJobs: 2 }).points,
    ).toBe(0);
    expect(
      jobPoints({ stars: 1, amountPaise: 80_000, raterWeight: 1, previousPairJobs: 0 }).points,
    ).toBe(-20);
  });

  it('decays linearly to half over 30 days, then drops out', () => {
    expect(ageWeight(0)).toBe(1);
    expect(ageWeight(15)).toBe(0.75);
    expect(ageWeight(30)).toBe(0.5);
    expect(ageWeight(31)).toBe(0);
  });

  it('clamps the score to 0..1000', () => {
    const now = new Date('2026-12-20T00:00:00Z');
    const at = now.toISOString();
    expect(scoreFrom([{ points: -50, createdAt: at }], now)).toBe(0);
    expect(scoreFrom([{ points: 5000, createdAt: at }], now)).toBe(1000);
    expect(
      scoreFrom(
        [{ points: 100, createdAt: new Date(now.getTime() - 15 * 86_400_000).toISOString() }],
        now,
      ),
    ).toBe(75);
  });
});
