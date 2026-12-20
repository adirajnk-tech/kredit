import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  jsonb,
  pgTable,
  real,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { tstz } from './_columns.js';
import { tasks } from './jobs.js';
import { staffAccounts } from './staff.js';
import { users } from './users.js';

export const disputes = pgTable(
  'disputes',
  {
    id: uuid('id').primaryKey(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id),
    raisedBy: uuid('raised_by')
      .notNull()
      .references(() => users.id),
    kind: text('kind').notNull(),
    description: text('description').notNull(),
    status: text('status').notNull().default('open'),
    outcome: text('outcome'),
    resolvedBy: uuid('resolved_by').references(() => staffAccounts.id),
    resolutionNote: text('resolution_note'),
    createdAt: tstz('created_at').notNull().defaultNow(),
    resolvedAt: tstz('resolved_at'),
  },
  (t) => [
    index('disputes_status_idx').on(t.status, t.createdAt),
    index('disputes_task_idx').on(t.taskId),
    check(
      'disputes_kind_ck',
      sql`${t.kind} in ('payment_not_received','quality','no_show','safety','other')`,
    ),
    check('disputes_status_ck', sql`${t.status} in ('open','resolved')`),
    check(
      'disputes_outcome_ck',
      sql`${t.outcome} is null or ${t.outcome} in ('worker_at_fault','customer_at_fault','no_fault')`,
    ),
  ],
);

/** Automatic anti-gaming signals and manual reports, reviewed in the admin queue. */
export const flags = pgTable(
  'flags',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    rule: text('rule').notNull(),
    severity: text('severity').notNull().default('medium'),
    /** The task, payment or event that triggered the flag, used to avoid duplicates. */
    sourceId: text('source_id'),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('open'),
    reviewedBy: uuid('reviewed_by').references(() => staffAccounts.id),
    reviewedAt: tstz('reviewed_at'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('flags_status_idx').on(t.status, t.createdAt),
    index('flags_user_idx').on(t.userId),
    check('flags_status_ck', sql`${t.status} in ('open','dismissed','actioned')`),
    check('flags_severity_ck', sql`${t.severity} in ('low','medium','high')`),
    index('flags_user_rule_source_idx').on(t.userId, t.rule, t.sourceId),
  ],
);

/** Every admin action, for accountability. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey(),
    /** The app user who acted (for example a leader), or null when staff or the system acted. */
    actorId: uuid('actor_id').references(() => users.id),
    /** The admin portal account that acted. */
    staffId: uuid('staff_id').references(() => staffAccounts.id),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('audit_log_target_idx').on(t.targetType, t.targetId),
    index('audit_log_created_idx').on(t.createdAt),
  ],
);

/** Location reports from workers (availability, job start and finish, event check-in), for fraud checks. */
export const locationPings = pgTable(
  'location_pings',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    accuracyM: real('accuracy_m'),
    mocked: boolean('mocked').notNull().default(false),
    source: text('source').notNull(),
    recordedAt: tstz('recorded_at').notNull(),
  },
  (t) => [
    index('location_pings_user_time_idx').on(t.userId, t.recordedAt),
    check(
      'location_pings_source_ck',
      sql`${t.source} in ('availability','task_start','task_complete','event_check_in','manual','sos')`,
    ),
  ],
);
