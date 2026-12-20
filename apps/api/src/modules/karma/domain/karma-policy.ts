/**
 * Karma policy: every tunable number in one place.
 * Changing a value here changes scoring everywhere; update docs/product/karma.md with it.
 */
export const KARMA_POLICY = {
  /** Karma is a rolling score over this many days. */
  windowDays: 30,
  /** Weight of an event at the end of the window (linear decay from 1.0 today). */
  minAgeWeight: 0.5,
  /** Displayed score range is 0..maxScore. */
  maxScore: 1000,

  /** Base points per star rating (the pitch's rating x 10, with penalties for 1 and 2 stars). */
  ratingBasePoints: { 1: -20, 2: -10, 3: 30, 4: 40, 5: 50 } as Record<number, number>,

  /** Job value tiers. Jobs below the first paid tier earn nothing, so tiny fake jobs are useless. */
  valueTiers: [
    { minPaise: 0, weight: 0 },
    { minPaise: 10_000, weight: 0.6 }, // Rs 100
    { minPaise: 50_000, weight: 1.0 }, // Rs 500
    { minPaise: 200_000, weight: 1.2 }, // Rs 2,000
  ],

  rater: {
    /** Accounts younger than this, or with no paid jobs, rate with low weight. */
    newAccountDays: 14,
    newRaterWeight: 0.3,
    normalWeight: 1.0,
    highKarmaThreshold: 600,
    highKarmaWeight: 1.2,
    /** A rater who gave the same star value to everyone (at least this many times) is down-weighted. */
    uniformRaterMinRatings: 5,
    uniformRaterWeight: 0.5,
  },

  /** Weight by how many paid jobs this customer-worker pair already had in the window. */
  repeatPairWeights: [1.0, 0.5, 0],

  /** At most this many Karma-earning jobs per worker per day. */
  dailyKarmaJobCap: 8,

  reliability: {
    onTimeBonus: 5,
    noShowPenalty: -15,
    lostDisputePenalty: -25,
    /** Start within this many minutes of the scheduled time counts as on time. */
    onTimeGraceMinutes: 15,
  },

  /** Worker must start within this distance of the task pin for presence proof. */
  presenceRadiusMeters: 300,

  bands: [
    { min: 0, band: 'new' },
    { min: 100, band: 'rising' },
    { min: 300, band: 'trusted' },
    { min: 600, band: 'top' },
  ],
} as const;

export type KarmaBand = (typeof KARMA_POLICY.bands)[number]['band'];
