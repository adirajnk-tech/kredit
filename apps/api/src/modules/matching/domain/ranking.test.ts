import { describe, expect, it } from 'vitest';
import { type Candidate, matchScore, rankCandidates } from './ranking.js';

const make = (id: string, overrides: Partial<Candidate> = {}): Candidate => ({
  workerId: id,
  karmaScore: 500,
  paidJobsLast7d: 5,
  lifetimePaidJobs: 50,
  hiredByContact: false,
  distanceMeters: 1000,
  radiusMeters: 5000,
  ...overrides,
});

describe('matchScore', () => {
  it('combines Karma, weekly jobs, mutual contacts and distance', () => {
    // 0.45*0.5 + 0.2*0.5 + 0 + 0.15*0.8
    expect(matchScore(make('a'))).toBeCloseTo(0.445);
    expect(matchScore(make('b', { hiredByContact: true }))).toBeCloseTo(0.645);
  });
});

describe('rankCandidates', () => {
  it('orders by score and drops workers outside their radius', () => {
    const ranked = rankCandidates([
      make('low', { karmaScore: 100 }),
      make('high', { karmaScore: 900 }),
      make('far', { distanceMeters: 6000 }),
    ]);
    expect(ranked.map((c) => c.workerId)).toEqual(['high', 'low']);
  });

  it('reserves a top-5 slot for a new worker', () => {
    const veterans = Array.from({ length: 6 }, (_, i) => make(`v${i}`, { karmaScore: 900 - i }));
    const newcomer = make('new', { karmaScore: 0, paidJobsLast7d: 0, lifetimePaidJobs: 1 });
    const ranked = rankCandidates([...veterans, newcomer]);
    expect(ranked[4]?.workerId).toBe('new');
    expect(ranked).toHaveLength(7);
  });
});
