import { describe, expect, it } from 'vitest';
import { MATCH_WEIGHTS, matchScore, topReasons } from './matching';

const full = { karma: 1, quality: 1, reliability: 1, mutual: 1, paidThisWeek: 1, nearness: 1 };

describe('matching (mirrors the server ranking v2)', () => {
  it('weights add up to 1', () => {
    expect(Object.values(MATCH_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('scores a perfect worker 1 and applies the watch penalty', () => {
    expect(matchScore(full)).toBe(1);
    expect(matchScore(full, true)).toBe(0.8);
  });

  it('explains the strongest reasons first', () => {
    const b = {
      karma: 0.2,
      quality: 0.9,
      reliability: 0.1,
      mutual: 1,
      paidThisWeek: 0,
      nearness: 0.5,
    };
    expect(topReasons(b)).toEqual(['Great ratings', 'Someone you know hired them']);
  });
});
