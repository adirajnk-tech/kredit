import type { Perspective, Place, PlaceReview } from '../domain/place.js';

export interface PlaceRepository {
  create(p: Omit<Place, 'status' | 'createdAt' | 'updatedAt'>, now: Date): Promise<Place>;
  findById(id: string): Promise<Place | null>;
  setStatus(id: string, status: Place['status'], staffId: string | null, now: Date): Promise<Place>;
  listActiveIn(
    box: { minLat: number; maxLat: number; minLng: number; maxLng: number },
    limit: number,
  ): Promise<Place[]>;
  upsertReview(r: Omit<PlaceReview, 'createdAt' | 'updatedAt'>, now: Date): Promise<PlaceReview>;
  listReviews(placeIds: string[]): Promise<PlaceReview[]>;
  countReviewsBySince(userId: string, since: Date): Promise<number>;
  findReview(
    placeId: string,
    userId: string,
    perspective: Perspective,
  ): Promise<PlaceReview | null>;
}
