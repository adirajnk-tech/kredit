import { describe, expect, it } from 'vitest';
import { badgesFor, containsIdNumber, expiryFor, isVerifiedWorker } from './verification.js';

const now = new Date('2027-01-10T00:00:00Z');
const approved = (
  kind: 'selfie' | 'id_seen' | 'police' | 'host_property',
  expiresAt: Date | null = null,
) => ({
  kind,
  status: 'approved' as const,
  reviewedAt: now,
  expiresAt,
});

describe('verification badges', () => {
  it('starts everyone at phone level', () => {
    expect(badgesFor([], 0, now)).toEqual({ level: 0, badges: ['phone'] });
  });
  it('uses the highest live check for the level', () => {
    const result = badgesFor([approved('selfie'), approved('id_seen')], 0, now);
    expect(result.level).toBe(2);
    expect(result.badges).toEqual(['phone', 'selfie', 'id_seen']);
  });
  it('ignores expired, pending and rejected checks', () => {
    const records = [
      approved('police', new Date('2027-01-01T00:00:00Z')),
      { kind: 'id_seen' as const, status: 'pending' as const, reviewedAt: null, expiresAt: null },
      { kind: 'selfie' as const, status: 'rejected' as const, reviewedAt: now, expiresAt: null },
    ];
    expect(badgesFor(records, 0, now).level).toBe(0);
  });
  it('needs three vouches for the vouched badge', () => {
    expect(badgesFor([], 2, now).badges).not.toContain('vouched');
    expect(isVerifiedWorker(badgesFor([], 3, now).badges)).toBe(true);
  });
  it('sets police checks to expire after a year', () => {
    expect(expiryFor('police', now).toISOString()).toBe('2028-01-10T00:00:00.000Z');
  });
});

describe('ID number guard', () => {
  it.each(['1234 5678 9012', '123456789012', 'PAN ABCDE1234F', 'voter ABC1234567'])(
    'refuses %s',
    (t) => {
      expect(containsIdNumber(t)).toBe(true);
    },
  );
  it('accepts a plain note', () => {
    expect(containsIdNumber('Saw Aadhaar card in person at Porvorim meetup, photo matched')).toBe(
      false,
    );
  });
});
