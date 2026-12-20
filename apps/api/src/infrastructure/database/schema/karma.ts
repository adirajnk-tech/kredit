import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, real, text, uuid } from 'drizzle-orm/pg-core';
import { tstz } from './_columns.js';
import { users } from './users.js';

/**
 * Append-only Karma ledger. Scores are never stored or edited directly: the 30-day score
 * is computed from these rows (with age decay), so every point is explainable.
 */
export const karmaEvents = pgTable(
  'karma_events',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    source: text('source').notNull(),
    sourceId: uuid('source_id'),
    /** Points before age decay. Decay is applied when the score is read. */
    points: real('points').notNull(),
    weights: jsonb('weights').$type<Record<string, unknown>>().notNull().default({}),
    reason: text('reason').notNull(),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('karma_events_user_time_idx').on(t.userId, t.createdAt),
    check(
      'karma_events_source_ck',
      sql`${t.source} in ('job','on_time','no_show','dispute','event','admin_adjustment','vouch','ride','skill')`,
    ),
  ],
);
