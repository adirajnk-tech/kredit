import { describe, expect, it } from 'vitest';
import { type Candidate, matchScore, rankCandidates, scoreBreakdown } from './ranking.js';
import { bayesianAverage, betaPosterior, upperConfidence, wilsonLowerBound } from './statistics.js';

const make = (id: string, overrides: Partial<Candidate> = {}): Candidate => ({
  workerId: id,
  karmaScore: 500,
  paidJobsLast7d: 5,
  lifetimePaidJobs: 50,
  hiredByContact: false,
  distanceMeters: 1000,
  radiusMeters: 5000,
  goodRatings: 40,
  poorRatings: 2,
  offersAccepted: 45,
  offersMissed: 5,
  jobsCompleted: 48,
  jobsFailed: 2,
  riskTier: 'clear',
  ...overrides,
});

describe('statistics', () => {
  it('shrinks small samples toward the prior', () => {
    expect(bayesianAverage(5, 1, 4, 5)).toBeCloseTo(4.1667, 3);
    expect(bayesianAverage(490, 100, 4, 5)).toBeCloseTo(4.857, 2);
  });

  it('computes Beta posteriors and an optimistic bound for little data', () => {
    expect(betaPosterior(0, 0).mean).toBe(0.5);
    expect(upperConfidence(0, 0)).toBeGreaterThan(upperConfidence(50, 50));
    expect(upperConfidence(100, 0)).toBeLessThanOrEqual(1);
  });

  it('gives a conservative Wilson bound', () => {
    expect(wilsonLowerBound(1, 1)).toBeLessThan(wilsonLowerBound(95, 100));
    expect(wilsonLowerBound(0, 0)).toBe(0);
  });
});

describe('matchScore', () => {
  it('adds the trust-link boost', () => {
    expect(matchScore(make('b', { hiredByContact: true })) - matchScore(make('a'))).toBeCloseTo(
      0.15,
      4,
    );
  });

  it('prefers reliable workers over ones who ignore offers and no-show', () => {
    const flaky = make('f', {
      offersAccepted: 5,
      offersMissed: 40,
      jobsCompleted: 10,
      jobsFailed: 10,
    });
    expect(scoreBreakdown(flaky).reliability).toBeLessThan(scoreBreakdown(make('r')).reliability);
    expect(matchScore(flaky)).toBeLessThan(matchScore(make('r')));
  });

  it('penalises accounts on risk watch', () => {
    expect(matchScore(make('w', { riskTier: 'watch' }))).toBeCloseTo(
      matchScore(make('c')) * 0.8,
      3,
    );
  });
});

describe('rankCandidates', () => {
  it('orders by score and drops workers outside their radius or on hold', () => {
    const ranked = rankCandidates([
      make('low', { karmaScore: 100 }),
      make('high', { karmaScore: 900 }),
      make('far', { distanceMeters: 6000 }),
      make('held', { riskTier: 'hold', karmaScore: 1000 }),
    ]);
    expect(ranked.map((c) => c.workerId)).toEqual(['high', 'low']);
    expect(ranked[0]!.breakdown.karma).toBe(0.9);
  });

  it('reserves a top-5 slot for a new worker', () => {
    const veterans = Array.from({ length: 6 }, (_, i) => make(`v${i}`, { karmaScore: 900 - i }));
    const newcomer = make('new', {
      karmaScore: 0,
      paidJobsLast7d: 0,
      lifetimePaidJobs: 1,
      goodRatings: 1,
      poorRatings: 0,
      offersAccepted: 1,
      offersMissed: 0,
      jobsCompleted: 1,
      jobsFailed: 0,
    });
    const ranked = rankCandidates([...veterans, newcomer]);
    expect(ranked[4]?.workerId).toBe('new');
    expect(ranked).toHaveLength(7);
  });
});
