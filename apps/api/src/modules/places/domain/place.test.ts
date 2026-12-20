import { describe, expect, it } from 'vitest';
import { placeScore, sameName, topTags } from './place.js';

describe('place ratings', () => {
  it('shrinks a single review toward the prior and weighs verified visits more', () => {
    expect(placeScore([])).toEqual({ stars: null, count: 0 });
    const one = placeScore([{ stars: 5, verifiedVisit: true }]);
    expect(one.stars).toBeLessThan(5);
    const verified = placeScore([{ stars: 1, verifiedVisit: true }]).stars!;
    const unverified = placeScore([{ stars: 1, verifiedVisit: false }]).stars!;
    expect(verified).toBeLessThan(unverified);
  });
  it('counts tags and compares names loosely', () => {
    expect(topTags([{ tags: ['clean', 'safe'] }, { tags: ['clean'] }])[0]).toEqual({
      tag: 'clean',
      count: 2,
    });
    expect(sameName('Hotel Mandovi', 'hotel  mandovi!')).toBe(true);
  });
});
