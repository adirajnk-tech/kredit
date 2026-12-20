import type { Candidate } from '../domain/ranking.js';

export interface CandidateQuery {
  categorySlug: string;
  lat: number;
  lng: number;
  customerId: string;
  now: Date;
  /** Search radius cap in metres; each worker's own radius also applies. */
  maxRadiusMeters: number;
  limit: number;
}

/** Reads available, eligible workers near a point with the stats ranking needs. */
export interface CandidateFinder {
  find(query: CandidateQuery): Promise<Candidate[]>;
}
