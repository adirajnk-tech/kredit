import { bayesianAverage } from '../../matching/domain/statistics.js';

export type PlaceKind = 'hotel' | 'homestay' | 'villa' | 'restaurant' | 'shop' | 'other';
export type Perspective = 'guest' | 'worker';

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  area: string | null;
  lat: number;
  lng: number;
  addedBy: string | null;
  status: 'active' | 'hidden';
  createdAt: Date;
  updatedAt: Date;
}

export interface PlaceReview {
  id: string;
  placeId: string;
  userId: string;
  perspective: Perspective;
  stars: number;
  tags: string[];
  comment: string | null;
  verifiedVisit: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Hotels, homestays, villas and shops rated two ways: by guests, and by the people who work
 * there ("pays on time", "treats staff with respect"). Reviews written on the spot count as a
 * verified visit and weigh more.
 */
export const PLACE_POLICY = {
  verifiedVisitRadiusMeters: 300,
  duplicateRadiusMeters: 150,
  searchRadiusMeters: 15_000,
  maxReviewsPerDay: 10,
  /** Prior for the Bayesian average: a new place starts near 3.5 stars until reviews arrive. */
  prior: 3.5,
  priorWeight: 3,
  unverifiedWeight: 0.5,
} as const;

export const PLACE_TAGS: Record<Perspective, string[]> = {
  guest: [
    'clean',
    'friendly_staff',
    'good_value',
    'safe',
    'good_food',
    'noisy',
    'overpriced',
    'dirty',
  ],
  worker: [
    'pays_on_time',
    'fair_pay',
    'respectful',
    'safe_for_women',
    'food_provided',
    'late_payment',
    'rude',
    'unsafe',
  ],
};

/** Weighted Bayesian average per perspective, with the number of reviews behind it. */
export function placeScore(reviews: Pick<PlaceReview, 'stars' | 'verifiedVisit'>[]) {
  if (!reviews.length) return { stars: null, count: 0 };
  let sum = 0;
  let weight = 0;
  for (const r of reviews) {
    const w = r.verifiedVisit ? 1 : PLACE_POLICY.unverifiedWeight;
    sum += r.stars * w;
    weight += w;
  }
  const stars = bayesianAverage(sum, weight, PLACE_POLICY.prior, PLACE_POLICY.priorWeight);
  return { stars: Math.round(stars * 10) / 10, count: reviews.length };
}

export function topTags(reviews: Pick<PlaceReview, 'tags'>[], limit = 4) {
  const counts = new Map<string, number>();
  for (const r of reviews) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag, count]) => ({ tag, count }));
}

export const sameName = (a: string, b: string) =>
  a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
