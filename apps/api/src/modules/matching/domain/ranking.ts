import { KARMA_POLICY } from '../../karma/domain/karma-policy.js';
import { upperConfidence } from './statistics.js';

/**
 * Worker ranking for a task. Pure function; see docs/product/matching.md.
 *
 *   MatchScore = 0.30 Karma + 0.20 Quality(UCB) + 0.15 Reliability + 0.15 TrustLink
 *              + 0.10 PaidThisWeek + 0.10 Nearness,   x 0.8 when the account is on risk watch
 *
 * Quality is an upper confidence bound on the share of good (4-5 star) paid jobs, so newcomers
 * are explored instead of buried. Reliability is the Bayesian estimate of accepting offers and
 * completing assigned jobs. One top-5 slot is also reserved for a new worker.
 */
export const MATCHING_POLICY = {
  weights: {
    karma: 0.3,
    quality: 0.2,
    reliability: 0.15,
    mutual: 0.15,
    paidThisWeek: 0.1,
    nearness: 0.1,
  },
  watchPenalty: 0.8,
  paidWeekCap: 10,
  newWorkerJobThreshold: 5,
  reservedSlotWithinTop: 5,
  maxCandidates: 20,
} as const;

export interface Candidate {
  workerId: string;
  karmaScore: number;
  paidJobsLast7d: number;
  lifetimePaidJobs: number;
  /** Someone in the customer's contacts paid this worker and rated 4 stars or more. */
  hiredByContact: boolean;
  distanceMeters: number;
  radiusMeters: number;
  /** Paid jobs the customer rated 4-5 stars, and 1-3 stars. */
  goodRatings: number;
  poorRatings: number;
  /** Offers answered with accept vs declined or left to expire. */
  offersAccepted: number;
  offersMissed: number;
  /** Assigned jobs that reached payment vs no-shows and cancellations after assignment. */
  jobsCompleted: number;
  jobsFailed: number;
  riskTier: 'clear' | 'watch' | 'hold';
}

export interface ScoreBreakdown {
  karma: number;
  quality: number;
  reliability: number;
  mutual: number;
  paidThisWeek: number;
  nearness: number;
}

export interface RankedCandidate extends Candidate {
  matchScore: number;
  breakdown: ScoreBreakdown;
  isNewWorker: boolean;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

export function scoreBreakdown(c: Candidate): ScoreBreakdown {
  const acceptance = (c.offersAccepted + 1) / (c.offersAccepted + c.offersMissed + 2);
  const completion = (c.jobsCompleted + 1) / (c.jobsCompleted + c.jobsFailed + 2);
  return {
    karma: clamp01(c.karmaScore / KARMA_POLICY.maxScore),
    quality: upperConfidence(c.goodRatings, c.poorRatings),
    reliability: 0.4 * acceptance + 0.6 * completion,
    mutual: c.hiredByContact ? 1 : 0,
    paidThisWeek: clamp01(
      Math.min(c.paidJobsLast7d, MATCHING_POLICY.paidWeekCap) / MATCHING_POLICY.paidWeekCap,
    ),
    nearness: c.radiusMeters > 0 ? clamp01(1 - c.distanceMeters / c.radiusMeters) : 0,
  };
}

export function matchScore(c: Candidate): number {
  const b = scoreBreakdown(c);
  const w = MATCHING_POLICY.weights;
  const score =
    w.karma * b.karma +
    w.quality * b.quality +
    w.reliability * b.reliability +
    w.mutual * b.mutual +
    w.paidThisWeek * b.paidThisWeek +
    w.nearness * b.nearness;
  return round4(c.riskTier === 'watch' ? score * MATCHING_POLICY.watchPenalty : score);
}

export function rankCandidates(candidates: Candidate[]): RankedCandidate[] {
  const ranked = candidates
    .filter((c) => c.distanceMeters <= c.radiusMeters && c.riskTier !== 'hold')
    .map((c) => {
      const breakdown = scoreBreakdown(c);
      return {
        ...c,
        breakdown: Object.fromEntries(
          Object.entries(breakdown).map(([k, v]) => [k, round4(v)]),
        ) as unknown as ScoreBreakdown,
        matchScore: matchScore(c),
        isNewWorker: c.lifetimePaidJobs < MATCHING_POLICY.newWorkerJobThreshold,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore || a.distanceMeters - b.distanceMeters);

  const top = MATCHING_POLICY.reservedSlotWithinTop;
  if (ranked.length > top && !ranked.slice(0, top).some((c) => c.isNewWorker)) {
    const newcomerIndex = ranked.findIndex((c, i) => i >= top && c.isNewWorker);
    if (newcomerIndex >= 0) {
      const [newcomer] = ranked.splice(newcomerIndex, 1);
      ranked.splice(top - 1, 0, newcomer!);
    }
  }
  return ranked.slice(0, MATCHING_POLICY.maxCandidates);
}
