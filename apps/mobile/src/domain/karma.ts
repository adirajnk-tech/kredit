import type { KarmaBand } from '@/api/types';

/**
 * The same Karma rules as the server (apps/api/src/modules/karma/domain/karma-policy.ts), used by
 * demo mode and to explain scores on screen. The server is always the source of truth.
 */
export const KARMA = {
  max: 1000,
  windowDays: 30,
  bands: [
    { band: 'top', min: 600 },
    { band: 'trusted', min: 300 },
    { band: 'rising', min: 100 },
    { band: 'new', min: 0 },
  ] as const,
  baseByStars: { 5: 50, 4: 40, 3: 30, 2: -10, 1: -20 } as Record<number, number>,
};

export function bandFor(score: number): KarmaBand {
  return KARMA.bands.find((b) => score >= b.min)!.band;
}

export function nextBand(score: number): { band: KarmaBand; needed: number } | null {
  const higher = [...KARMA.bands].reverse().find((b) => b.min > score);
  return higher ? { band: higher.band, needed: higher.min - score } : null;
}

/** Job size weight: tiny jobs earn nothing, so fake ₹10 jobs are useless. */
export function valueWeight(amountPaise: number): number {
  if (amountPaise < 10_000) return 0;
  if (amountPaise < 50_000) return 0.6;
  if (amountPaise < 200_000) return 1.0;
  return 1.2;
}

export function repeatWeight(previousPaidJobsWithSamePair: number): number {
  if (previousPaidJobsWithSamePair === 0) return 1;
  if (previousPaidJobsWithSamePair === 1) return 0.5;
  return 0;
}

export interface JobPointsInput {
  stars: number;
  amountPaise: number;
  raterWeight: number;
  previousPairJobs: number;
}

export function jobPoints(input: JobPointsInput) {
  const base = KARMA.baseByStars[input.stars] ?? 0;
  const value = valueWeight(input.amountPaise);
  const repeat = repeatWeight(input.previousPairJobs);
  const points = Math.round(base * value * input.raterWeight * repeat * 100) / 100;
  return { points, base, value, rater: input.raterWeight, repeat };
}

/** Newer points count more: weight falls from 1 today to 0.5 at day 30, then 0. */
export function ageWeight(ageDays: number): number {
  if (ageDays < 0) return 1;
  if (ageDays > KARMA.windowDays) return 0;
  return 1 - 0.5 * (ageDays / KARMA.windowDays);
}

export function scoreFrom(events: { points: number; createdAt: string }[], now: Date): number {
  const total = events.reduce((sum, e) => {
    const age = (now.getTime() - new Date(e.createdAt).getTime()) / 86_400_000;
    return sum + e.points * ageWeight(age);
  }, 0);
  return Math.max(0, Math.min(KARMA.max, Math.round(total)));
}
