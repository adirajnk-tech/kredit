import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { tstz } from './_columns.js';
import { tasks } from './jobs.js';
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
    resolvedBy: uuid('resolved_by').references(() => users.id),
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
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('open'),
    reviewedBy: uuid('reviewed_by').references(() => users.id),
    reviewedAt: tstz('reviewed_at'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('flags_status_idx').on(t.status, t.createdAt),
    index('flags_user_idx').on(t.userId),
    check('flags_status_ck', sql`${t.status} in ('open','dismissed','actioned')`),
  ],
);

/** Every admin action, for accountability. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey(),
    actorId: uuid('actor_id').references(() => users.id),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [index('audit_log_target_idx').on(t.targetType, t.targetId)],
);
