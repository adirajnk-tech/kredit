export type Exchange = 'money' | 'karma' | 'either';
export type SessionExchange = 'money' | 'karma';
export type ListingStatus = 'active' | 'paused' | 'hidden';
export type SessionStatus = 'requested' | 'accepted' | 'declined' | 'cancelled' | 'completed';

export interface SkillListing {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  tags: string[];
  exchange: Exchange;
  ratePaise: number | null;
  area: string | null;
  lat: number;
  lng: number;
  remote: boolean;
  status: ListingStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface SkillSession {
  id: string;
  listingId: string;
  providerId: string;
  learnerId: string;
  exchange: SessionExchange;
  message: string;
  status: SessionStatus;
  stars: number | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Skill exchange: someone good at something (English, computers, cooking, guitar, tailoring)
 * helps someone else, for money or for Karma. Karma is never paid by a person: the helper earns
 * a small, capped amount from KREDIT when the learner confirms the session happened.
 */
export const SKILL_POLICY = {
  maxListingsPerUser: 5,
  searchRadiusMeters: 15_000,
  karmaPerSession: 5,
  maxSkillKarmaPer30Days: 40,
  /** The same two people earn Karma together at most once a week. */
  pairCooldownDays: 7,
  maxOpenRequestsPerLearner: 5,
} as const;

/** Lower-case, trimmed, de-duplicated tags, at most 8. */
export function normalizeTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 2))].slice(
    0,
    8,
  );
}

export function matchesQuery(
  listing: Pick<SkillListing, 'title' | 'description' | 'tags'>,
  q: string,
) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay =
    `${listing.title} ${listing.description ?? ''} ${listing.tags.join(' ')}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}
