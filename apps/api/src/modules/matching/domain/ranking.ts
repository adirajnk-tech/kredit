import { KARMA_POLICY } from '../../karma/domain/karma-policy.js';

/**
 * Worker ranking for a task. Pure function; see docs/product/matching.md.
 *
 * MatchScore = 0.45 K_norm + 0.20 P_week + 0.20 M_mutual + 0.15 D_near
 */
export const MATCHING_POLICY = {
  weights: { karma: 0.45, paidThisWeek: 0.2, mutual: 0.2, nearness: 0.15 },
  /** Paid jobs this week are capped at this value before scaling to 0..1. */
  paidWeekCap: 10,
  /** Workers with fewer lifetime paid jobs than this count as new. */
  newWorkerJobThreshold: 5,
  /** One of the top N slots is reserved for a new worker, so newcomers get a fair start. */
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
}

export interface RankedCandidate extends Candidate {
  matchScore: number;
  isNewWorker: boolean;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function matchScore(c: Candidate): number {
  const w = MATCHING_POLICY.weights;
  const kNorm = clamp01(c.karmaScore / KARMA_POLICY.maxScore);
  const pWeek = clamp01(
    Math.min(c.paidJobsLast7d, MATCHING_POLICY.paidWeekCap) / MATCHING_POLICY.paidWeekCap,
  );
  const mutual = c.hiredByContact ? 1 : 0;
  const near = c.radiusMeters > 0 ? clamp01(1 - c.distanceMeters / c.radiusMeters) : 0;
  const score = w.karma * kNorm + w.paidThisWeek * pWeek + w.mutual * mutual + w.nearness * near;
  return Math.round(score * 10_000) / 10_000;
}

export function rankCandidates(candidates: Candidate[]): RankedCandidate[] {
  const ranked = candidates
    .filter((c) => c.distanceMeters <= c.radiusMeters)
    .map((c) => ({
      ...c,
      matchScore: matchScore(c),
      isNewWorker: c.lifetimePaidJobs < MATCHING_POLICY.newWorkerJobThreshold,
    }))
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
