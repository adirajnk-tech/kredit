import { DAY_MS } from '../../../shared/domain/clock.js';

/**
 * Gamification: levels, badges, weekly streaks and quests. Everything is derived from things
 * that really happened (the Karma ledger, ratings, checks), so there is nothing to farm.
 * The app shows names and progress bars only; the point values below stay in the code and docs.
 */
export interface ActivityEvent {
  source: string;
  points: number;
  createdAt: Date;
}

export interface ProgressInput {
  events: ActivityEvent[];
  ratingsReceived: { stars: number; createdAt: Date }[];
  verificationLevel: number;
  jobsPosted: number;
}

const XP: Record<string, number> = { job: 10, on_time: 2, event: 8, ride: 4, skill: 6 };

export const LEVELS = [
  { level: 1, name: 'Naya', xp: 0 },
  { level: 2, name: 'Sahayak', xp: 50 },
  { level: 3, name: 'Kushal', xp: 150 },
  { level: 4, name: 'Vishwasu', xp: 400 },
  { level: 5, name: 'Ustad', xp: 900 },
  { level: 6, name: 'Goa Star', xp: 2000 },
] as const;

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: string;
  earned: boolean;
}

export interface Quest {
  id: string;
  title: string;
  icon: string;
  progress: number;
  goal: number;
  done: boolean;
}

const positive = (e: ActivityEvent) => e.points > 0;
const count = (events: ActivityEvent[], source: string) =>
  events.filter((e) => e.source === source && positive(e)).length;

/** Monday 00:00 IST of the week containing `at`. */
export function weekStart(at: Date): Date {
  const offset = 330 * 60_000;
  const local = new Date(at.getTime() + offset);
  const day = (local.getUTCDay() + 6) % 7; // Monday = 0
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(midnight - day * DAY_MS - offset);
}

/** Weeks in a row (this week or last week counts as "still going") with real activity. */
export function weeklyStreak(events: ActivityEvent[], now: Date): number {
  const weeks = new Set(
    events
      .filter((e) => positive(e) && e.source in XP && e.source !== 'on_time')
      .map((e) => weekStart(e.createdAt).getTime()),
  );
  let cursor = weekStart(now).getTime();
  if (!weeks.has(cursor)) cursor -= 7 * DAY_MS;
  let streak = 0;
  while (weeks.has(cursor)) {
    streak++;
    cursor -= 7 * DAY_MS;
  }
  return streak;
}

export function computeProgress(input: ProgressInput, now: Date) {
  const xp = input.events.filter(positive).reduce((sum, e) => sum + (XP[e.source] ?? 0), 0);
  const current = [...LEVELS].reverse().find((l) => xp >= l.xp) ?? LEVELS[0];
  const next = LEVELS.find((l) => l.xp > xp) ?? null;
  const jobs = count(input.events, 'job');
  const fiveStars = input.ratingsReceived.filter((r) => r.stars === 5).length;
  const since = weekStart(now);
  const thisWeek = input.events.filter((e) => e.createdAt >= since && positive(e));
  const streak = weeklyStreak(input.events, now);

  const badge = (
    id: string,
    icon: string,
    title: string,
    description: string,
    earned: boolean,
  ): Badge => ({
    id,
    icon,
    title,
    description,
    earned,
  });
  const badges: Badge[] = [
    badge('first_job', '🎉', 'First paid job', 'Finish your first paid job', jobs >= 1),
    badge('ten_jobs', '🔟', 'Ten jobs', 'Finish 10 paid jobs', jobs >= 10),
    badge('fifty_jobs', '🏅', 'Fifty jobs', 'Finish 50 paid jobs', jobs >= 50),
    badge('five_star', '⭐', 'Five-star five', 'Get five 5-star ratings', fiveStars >= 5),
    badge(
      'on_time',
      '⏰',
      'Always on time',
      'Arrive on time for 5 jobs',
      count(input.events, 'on_time') >= 5,
    ),
    badge(
      'community',
      '🌱',
      'Community hero',
      'Attend 3 community events',
      count(input.events, 'event') >= 3,
    ),
    badge('rides', '🚗', 'Road buddy', 'Share 5 rides', count(input.events, 'ride') >= 5),
    badge(
      'mentor',
      '🎓',
      'Mentor',
      'Help 3 people learn a skill',
      count(input.events, 'skill') >= 3,
    ),
    badge(
      'verified',
      '🪪',
      'Verified',
      'Complete any verification check',
      input.verificationLevel >= 1,
    ),
    badge('streak', '🔥', 'On fire', 'Stay active 4 weeks in a row', streak >= 4),
    badge('host', '🏡', 'Local hirer', 'Post 3 jobs for local workers', input.jobsPosted >= 3),
  ];

  const quest = (
    id: string,
    icon: string,
    title: string,
    progress: number,
    goal: number,
  ): Quest => ({
    id,
    icon,
    title,
    progress: Math.min(progress, goal),
    goal,
    done: progress >= goal,
  });
  const quests: Quest[] = [
    quest('week_jobs', '🧰', 'Finish 2 paid jobs this week', count(thisWeek, 'job'), 2),
    quest(
      'week_five_star',
      '⭐',
      'Earn a 5-star rating this week',
      input.ratingsReceived.filter((r) => r.stars === 5 && r.createdAt >= since).length,
      1,
    ),
    quest('week_event', '🌱', 'Join a community event this week', count(thisWeek, 'event'), 1),
    quest(
      'week_help',
      '🤝',
      'Share a ride or teach a skill this week',
      count(thisWeek, 'ride') + count(thisWeek, 'skill'),
      1,
    ),
  ];

  return {
    level: current.level,
    levelName: current.name,
    nextLevelName: next?.name ?? null,
    /** 0..1 progress to the next level; 1 at the top level. */
    toNextLevel: next ? Math.round(((xp - current.xp) / (next.xp - current.xp)) * 100) / 100 : 1,
    streakWeeks: streak,
    badges,
    quests,
    questsResetAt: new Date(since.getTime() + 7 * DAY_MS),
  };
}
