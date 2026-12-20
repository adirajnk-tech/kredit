import { sql } from 'drizzle-orm';
import {
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  real,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { timestamps, tstz } from './_columns.js';
import { categories } from './catalog.js';
import { users } from './users.js';

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id),
    categorySlug: text('category_slug')
      .notNull()
      .references(() => categories.slug),
    title: text('title').notNull(),
    description: text('description'),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    addressText: text('address_text'),
    budgetPaise: integer('budget_paise').notNull(),
    photoUrls: text('photo_urls').array().notNull().default(sql`ARRAY[]::text[]`),
    scheduledFor: tstz('scheduled_for').notNull(),
    status: text('status').notNull().default('open'),
    assignedWorkerId: uuid('assigned_worker_id').references(() => users.id),
    assignedAt: tstz('assigned_at'),
    otpFailedAttempts: integer('otp_failed_attempts').notNull().default(0),
    startedAt: tstz('started_at'),
    startDistanceM: real('start_distance_m'),
    completedAt: tstz('completed_at'),
    completeDistanceM: real('complete_distance_m'),
    closedAt: tstz('closed_at'),
    cancelledAt: tstz('cancelled_at'),
    cancelReason: text('cancel_reason'),
    ...timestamps,
  },
  (t) => [
    index('tasks_customer_idx').on(t.customerId, t.createdAt),
    index('tasks_worker_idx').on(t.assignedWorkerId, t.createdAt),
    index('tasks_status_idx').on(t.status),
    check(
      'tasks_status_ck',
      sql`${t.status} in ('open','offered','assigned','in_progress','completed','paid','closed','cancelled','disputed')`,
    ),
    check('tasks_budget_ck', sql`${t.budgetPaise} > 0`),
  ],
);

export const taskOffers = pgTable(
  'task_offers',
  {
    id: uuid('id').primaryKey(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    workerId: uuid('worker_id')
      .notNull()
      .references(() => users.id),
    matchScore: real('match_score'),
    status: text('status').notNull().default('pending'),
    sentAt: tstz('sent_at').notNull().defaultNow(),
    expiresAt: tstz('expires_at').notNull(),
    respondedAt: tstz('responded_at'),
  },
  (t) => [
    uniqueIndex('task_offers_task_worker_uq').on(t.taskId, t.workerId),
    index('task_offers_worker_idx').on(t.workerId, t.status),
    check(
      'task_offers_status_ck',
      sql`${t.status} in ('pending','accepted','declined','expired','superseded','withdrawn')`,
    ),
  ],
);

/** Per-task chat, so phone numbers are not exchanged. Polled over REST in v0.1. */
export const taskMessages = pgTable(
  'task_messages',
  {
    id: uuid('id').primaryKey(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id),
    body: text('body').notNull(),
    /** A safety warning shown with the message (scam language, links, payment requests). */
    warning: text('warning'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [index('task_messages_task_idx').on(t.taskId, t.createdAt)],
);
