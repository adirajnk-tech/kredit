import type { ScoreBreakdown } from '@/api/types';

/** Same weights as the server (apps/api/src/modules/matching/domain/ranking.ts). */
export const MATCH_WEIGHTS: Record<keyof ScoreBreakdown, number> = {
  karma: 0.3,
  quality: 0.2,
  reliability: 0.15,
  mutual: 0.15,
  paidThisWeek: 0.1,
  nearness: 0.1,
};

export const SIGNAL_LABELS: Record<keyof ScoreBreakdown, string> = {
  karma: 'Karma',
  quality: 'Ratings',
  reliability: 'Reliability',
  mutual: 'Trusted link',
  paidThisWeek: 'Busy this week',
  nearness: 'Nearby',
};

export function matchScore(b: ScoreBreakdown, onWatch = false): number {
  const sum = (Object.keys(MATCH_WEIGHTS) as (keyof ScoreBreakdown)[]).reduce(
    (acc, k) => acc + MATCH_WEIGHTS[k] * b[k],
    0,
  );
  return Math.round(sum * (onWatch ? 0.8 : 1) * 10_000) / 10_000;
}

/** The two strongest reasons a worker ranks where they do, in plain words. */
export function topReasons(b: ScoreBreakdown, count = 2): string[] {
  const phrases: Record<keyof ScoreBreakdown, string> = {
    karma: 'High Karma',
    quality: 'Great ratings',
    reliability: 'Shows up and finishes',
    mutual: 'Someone you know hired them',
    paidThisWeek: 'Active this week',
    nearness: 'Very close to you',
  };
  return (Object.keys(MATCH_WEIGHTS) as (keyof ScoreBreakdown)[])
    .map((k) => ({ k, v: MATCH_WEIGHTS[k] * b[k] }))
    .filter((x) => x.v > 0.02)
    .sort((a, z) => z.v - a.v)
    .slice(0, count)
    .map((x) => phrases[x.k]);
}
