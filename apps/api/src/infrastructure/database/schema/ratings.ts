import { sql } from 'drizzle-orm';
import { check, index, pgTable, smallint, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { tstz } from './_columns.js';
import { tasks } from './jobs.js';
import { users } from './users.js';

/** Two-sided ratings. Each side is hidden from the other until both submit or 48 hours pass. */
export const ratings = pgTable(
  'ratings',
  {
    id: uuid('id').primaryKey(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id),
    raterId: uuid('rater_id')
      .notNull()
      .references(() => users.id),
    rateeId: uuid('ratee_id')
      .notNull()
      .references(() => users.id),
    direction: text('direction').notNull(),
    stars: smallint('stars').notNull(),
    tags: text('tags').array().notNull().default(sql`ARRAY[]::text[]`),
    comment: text('comment'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('ratings_task_rater_uq').on(t.taskId, t.raterId),
    index('ratings_ratee_idx').on(t.rateeId, t.createdAt),
    index('ratings_rater_idx').on(t.raterId, t.createdAt),
    check('ratings_stars_ck', sql`${t.stars} between 1 and 5`),
    check(
      'ratings_direction_ck',
      sql`${t.direction} in ('customer_to_worker','worker_to_customer')`,
    ),
  ],
);
