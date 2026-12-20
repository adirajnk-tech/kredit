import type { ListingStatus, SessionStatus, SkillListing, SkillSession } from '../domain/skill.js';

export interface SkillRepository {
  createListing(
    l: Omit<SkillListing, 'status' | 'createdAt' | 'updatedAt'>,
    now: Date,
  ): Promise<SkillListing>;
  findListing(id: string): Promise<SkillListing | null>;
  updateListing(
    id: string,
    patch: Partial<Omit<SkillListing, 'id' | 'userId' | 'createdAt'>>,
    now: Date,
  ): Promise<SkillListing>;
  countActiveListings(userId: string): Promise<number>;
  listByUser(userId: string): Promise<SkillListing[]>;
  /** Right to erasure: hide every listing of a deleted account. */
  hideAllFor(userId: string, now: Date): Promise<void>;
  /** Active listings in the box, plus remote ones anywhere. */
  listActive(input: {
    box: { minLat: number; maxLat: number; minLng: number; maxLng: number };
    limit: number;
  }): Promise<SkillListing[]>;
  createSession(
    s: Omit<SkillSession, 'status' | 'stars' | 'completedAt' | 'createdAt' | 'updatedAt'>,
    now: Date,
  ): Promise<SkillSession>;
  findSession(id: string): Promise<SkillSession | null>;
  updateSession(
    id: string,
    patch: { status?: SessionStatus; stars?: number | null; completedAt?: Date | null },
    now: Date,
  ): Promise<SkillSession>;
  listSessionsFor(userId: string, limit: number): Promise<SkillSession[]>;
  countOpenRequests(learnerId: string): Promise<number>;
  /** Last completed Karma session between the two, in either direction. */
  lastKarmaSessionBetween(a: string, b: string): Promise<Date | null>;
}

export type { ListingStatus };
