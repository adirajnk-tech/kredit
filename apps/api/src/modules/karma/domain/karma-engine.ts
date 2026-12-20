import { DAY_MS } from '../../../shared/domain/clock.js';
import { KARMA_POLICY, type KarmaBand } from './karma-policy.js';

/**
 * The Karma engine: pure functions, no I/O. See docs/product/karma.md for the rationale.
 *
 * JobPoints = base(stars) x w_value x w_rater x w_repeat   (stored in the ledger)
 * Score     = sum over the last 30 days of points x w_age   (computed on read)
 */

export interface RaterProfile {
  accountAgeDays: number;
  /** Confirmed paid jobs this person has had as a customer (before this one). */
  paidJobsAsCustomer: number;
  /** The rater's own current 30-day Karma score. */
  karmaScore: number;
  /** Star values this rater gave in earlier ratings (most recent first is fine). */
  previousStarsGiven: number[];
}

export interface JobKarmaInput {
  stars: number;
  amountPaise: number;
  rater: RaterProfile;
  /** Confirmed paid jobs between the same customer and worker earlier in the window. */
  priorPairJobsInWindow: number;
  /** Karma-earning jobs the worker already got today. */
  workerKarmaJobsToday: number;
  /** Collusion signals: customer and worker share a device or a UPI ID. */
  collusion: { sharedDevice: boolean; sharedUpi: boolean };
}

export interface JobKarmaResult {
  points: number;
  weights: {
    base: number;
    value: number;
    rater: number;
    repeat: number;
  };
  /** When set, the job earns zero and the reason is recorded (and possibly flagged). */
  blockedBy: 'shared_device' | 'shared_upi' | 'daily_cap' | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function basePoints(stars: number): number {
  const points = KARMA_POLICY.ratingBasePoints[stars];
  if (points === undefined) throw new RangeError(`stars must be 1..5, got ${stars}`);
  return points;
}

export function valueWeight(amountPaise: number): number {
  let weight = 0;
  for (const tier of KARMA_POLICY.valueTiers) {
    if (amountPaise >= tier.minPaise) weight = tier.weight;
  }
  return weight;
}

export function raterWeight(rater: RaterProfile): number {
  const p = KARMA_POLICY.rater;
  let weight: number;
  if (rater.accountAgeDays < p.newAccountDays || rater.paidJobsAsCustomer === 0) {
    weight = p.newRaterWeight;
  } else if (rater.karmaScore >= p.highKarmaThreshold) {
    weight = p.highKarmaWeight;
  } else {
    weight = p.normalWeight;
  }
  const given = rater.previousStarsGiven;
  if (given.length >= p.uniformRaterMinRatings && given.every((s) => s === given[0])) {
    weight *= p.uniformRaterWeight;
  }
  return weight;
}

export function repeatWeight(priorPairJobsInWindow: number): number {
  const weights = KARMA_POLICY.repeatPairWeights;
  return weights[Math.min(priorPairJobsInWindow, weights.length - 1)] ?? 0;
}

export function computeJobKarma(input: JobKarmaInput): JobKarmaResult {
  const weights = {
    base: basePoints(input.stars),
    value: valueWeight(input.amountPaise),
    rater: raterWeight(input.rater),
    repeat: repeatWeight(input.priorPairJobsInWindow),
  };

  let blockedBy: JobKarmaResult['blockedBy'] = null;
  if (input.collusion.sharedDevice) blockedBy = 'shared_device';
  else if (input.collusion.sharedUpi) blockedBy = 'shared_upi';
  else if (input.workerKarmaJobsToday >= KARMA_POLICY.dailyKarmaJobCap) blockedBy = 'daily_cap';

  const points = blockedBy
    ? 0
    : round2(weights.base * weights.value * weights.rater * weights.repeat);
  return { points: points === 0 ? 0 : points, weights, blockedBy };
}

/** Linear decay from 1.0 (today) to minAgeWeight (end of window), then 0. */
export function ageWeight(eventAt: Date, now: Date): number {
  const ageDays = (now.getTime() - eventAt.getTime()) / DAY_MS;
  if (ageDays < 0) return 1;
  if (ageDays >= KARMA_POLICY.windowDays) return 0;
  return 1 - (1 - KARMA_POLICY.minAgeWeight) * (ageDays / KARMA_POLICY.windowDays);
}

export interface LedgerEntry {
  points: number;
  createdAt: Date;
}

export function scoreFromLedger(entries: LedgerEntry[], now: Date): number {
  const raw = entries.reduce((sum, e) => sum + e.points * ageWeight(e.createdAt, now), 0);
  return Math.max(0, Math.min(KARMA_POLICY.maxScore, Math.round(raw)));
}

export function bandFor(score: number): KarmaBand {
  let band: KarmaBand = 'new';
  for (const b of KARMA_POLICY.bands) {
    if (score >= b.min) band = b.band;
  }
  return band;
}

export function windowStart(now: Date): Date {
  return new Date(now.getTime() - KARMA_POLICY.windowDays * DAY_MS);
}
