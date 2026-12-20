import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../../shared/domain/clock.js';
import { computeProgress, weeklyStreak, weekStart } from './progress.js';

const now = new Date('2026-12-23T06:00:00Z'); // Wednesday in IST
const ev = (source: string, daysAgo: number, points = 5) => ({
  source,
  points,
  createdAt: new Date(now.getTime() - daysAgo * DAY_MS),
});

describe('progress', () => {
  it('starts weeks on Monday in IST', () => {
    expect(weekStart(now).toISOString()).toBe('2026-12-20T18:30:00.000Z');
  });

  it('counts a streak of active weeks, allowing this week to be empty so far', () => {
    expect(weeklyStreak([ev('job', 8), ev('job', 15), ev('job', 22)], now)).toBe(3);
    expect(weeklyStreak([ev('job', 1), ev('job', 8)], now)).toBe(2);
    expect(weeklyStreak([ev('job', 15)], now)).toBe(0);
    expect(weeklyStreak([ev('job', 1, -10)], now)).toBe(0);
  });

  it('levels up from real activity and tracks weekly quests', () => {
    const events = [...Array.from({ length: 6 }, (_, i) => ev('job', i * 3)), ev('event', 1)];
    const p = computeProgress(
      {
        events,
        ratingsReceived: [{ stars: 5, createdAt: now }],
        verificationLevel: 1,
        jobsPosted: 0,
      },
      now,
    );
    expect(p.levelName).toBe('Sahayak');
    expect(p.nextLevelName).toBe('Kushal');
    expect(p.toNextLevel).toBeGreaterThan(0);
    expect(p.badges.find((b) => b.id === 'first_job')?.earned).toBe(true);
    expect(p.badges.find((b) => b.id === 'verified')?.earned).toBe(true);
    expect(p.quests.find((q) => q.id === 'week_jobs')).toMatchObject({
      progress: 1,
      goal: 2,
      done: false,
    });
    expect(p.quests.find((q) => q.id === 'week_event')?.done).toBe(true);
    expect(p.quests.find((q) => q.id === 'week_five_star')?.done).toBe(true);
  });
});
