import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../../shared/domain/clock.js';
import {
  ageWeight,
  bandFor,
  computeJobKarma,
  type JobKarmaInput,
  raterWeight,
  scoreFromLedger,
  valueWeight,
} from './karma-engine.js';

const trustedRater = {
  accountAgeDays: 60,
  paidJobsAsCustomer: 3,
  karmaScore: 200,
  previousStarsGiven: [5, 4, 5],
};

const baseInput: JobKarmaInput = {
  stars: 5,
  amountPaise: 80_000,
  rater: trustedRater,
  priorPairJobsInWindow: 0,
  workerKarmaJobsToday: 0,
  collusion: { sharedDevice: false, sharedUpi: false },
};

describe('computeJobKarma', () => {
  it('gives the full 50 points for a 5-star Rs 800 job from a normal rater', () => {
    expect(computeJobKarma(baseInput).points).toBe(50);
  });

  it('gives nothing for jobs under Rs 100', () => {
    expect(computeJobKarma({ ...baseInput, amountPaise: 9_999 }).points).toBe(0);
  });

  it('scales by job value tier', () => {
    expect(valueWeight(10_000)).toBe(0.6);
    expect(valueWeight(49_999)).toBe(0.6);
    expect(valueWeight(50_000)).toBe(1);
    expect(valueWeight(200_000)).toBe(1.2);
  });

  it('penalises 1 and 2 star ratings', () => {
    expect(computeJobKarma({ ...baseInput, stars: 1 }).points).toBe(-20);
    expect(computeJobKarma({ ...baseInput, stars: 2 }).points).toBe(-10);
  });

  it('halves the second job for the same pair and zeroes the third', () => {
    expect(computeJobKarma({ ...baseInput, priorPairJobsInWindow: 1 }).points).toBe(25);
    expect(computeJobKarma({ ...baseInput, priorPairJobsInWindow: 2 }).points).toBe(0);
    expect(computeJobKarma({ ...baseInput, priorPairJobsInWindow: 7 }).points).toBe(0);
  });

  it('blocks collusion and the daily cap', () => {
    const device = computeJobKarma({
      ...baseInput,
      collusion: { sharedDevice: true, sharedUpi: false },
    });
    expect(device).toMatchObject({ points: 0, blockedBy: 'shared_device' });
    const upi = computeJobKarma({
      ...baseInput,
      collusion: { sharedDevice: false, sharedUpi: true },
    });
    expect(upi.blockedBy).toBe('shared_upi');
    expect(computeJobKarma({ ...baseInput, workerKarmaJobsToday: 8 }).blockedBy).toBe('daily_cap');
  });

  it('rejects invalid star values', () => {
    expect(() => computeJobKarma({ ...baseInput, stars: 6 })).toThrow(RangeError);
  });
});

describe('raterWeight', () => {
  it('down-weights new accounts and raters without paid jobs', () => {
    expect(raterWeight({ ...trustedRater, accountAgeDays: 3 })).toBe(0.3);
    expect(raterWeight({ ...trustedRater, paidJobsAsCustomer: 0 })).toBe(0.3);
  });

  it('up-weights high-Karma raters', () => {
    expect(raterWeight({ ...trustedRater, karmaScore: 700 })).toBe(1.2);
  });

  it('halves raters who give everyone the same stars', () => {
    expect(raterWeight({ ...trustedRater, previousStarsGiven: [5, 5, 5, 5, 5] })).toBe(0.5);
    expect(raterWeight({ ...trustedRater, previousStarsGiven: [5, 5, 5, 5] })).toBe(1);
  });
});

describe('score over the 30-day window', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const daysAgo = (d: number) => new Date(now.getTime() - d * DAY_MS);

  it('decays linearly from 1.0 to 0.5, then drops out', () => {
    expect(ageWeight(now, now)).toBe(1);
    expect(ageWeight(daysAgo(15), now)).toBeCloseTo(0.75);
    expect(ageWeight(daysAgo(29.99), now)).toBeCloseTo(0.5, 2);
    expect(ageWeight(daysAgo(30), now)).toBe(0);
  });

  it('sums decayed points, clamped to 0..1000', () => {
    expect(
      scoreFromLedger(
        [
          { points: 50, createdAt: now },
          { points: 40, createdAt: daysAgo(15) },
          { points: 50, createdAt: daysAgo(31) },
        ],
        now,
      ),
    ).toBe(80);
    expect(scoreFromLedger([{ points: -100, createdAt: now }], now)).toBe(0);
    expect(scoreFromLedger([{ points: 5000, createdAt: now }], now)).toBe(1000);
  });

  it('maps scores to bands', () => {
    expect(bandFor(0)).toBe('new');
    expect(bandFor(99)).toBe('new');
    expect(bandFor(100)).toBe('rising');
    expect(bandFor(300)).toBe('trusted');
    expect(bandFor(600)).toBe('top');
  });
});
