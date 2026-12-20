import { sql } from 'drizzle-orm';
import { boolean, check, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { tstz } from './_columns.js';
import { staffAccounts } from './staff.js';
import { users } from './users.js';

/**
 * Support tickets, grievances and DPDP data requests (access, correction, erasure, withdrawal).
 * Tickets come from the app, or are logged by staff from WhatsApp, email or a phone call.
 */
export const supportTickets = pgTable(
  'support_tickets',
  {
    id: uuid('id').primaryKey(),
    /** Short human reference shown to the user, for example KR-4F7Q2. */
    reference: text('reference').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    channel: text('channel').notNull(),
    kind: text('kind').notNull(),
    subject: text('subject').notNull(),
    /** Contact given on a ticket logged by staff for someone without the app. */
    contact: text('contact'),
    status: text('status').notNull().default('open'),
    assignedTo: uuid('assigned_to').references(() => staffAccounts.id),
    dueAt: tstz('due_at').notNull(),
    createdAt: tstz('created_at').notNull().defaultNow(),
    updatedAt: tstz('updated_at').notNull().defaultNow(),
    resolvedAt: tstz('resolved_at'),
  },
  (t) => [
    index('support_tickets_status_idx').on(t.status, t.dueAt),
    index('support_tickets_user_idx').on(t.userId),
    check(
      'support_tickets_channel_ck',
      sql`${t.channel} in ('app','whatsapp','email','phone','web')`,
    ),
    check(
      'support_tickets_kind_ck',
      sql`${t.kind} in ('help','grievance','safety','data_access','data_correction','data_erasure','consent_withdrawal')`,
    ),
    check('support_tickets_status_ck', sql`${t.status} in ('open','waiting_on_user','resolved')`),
  ],
);

export const supportMessages = pgTable(
  'support_messages',
  {
    id: uuid('id').primaryKey(),
    ticketId: uuid('ticket_id')
      .notNull()
      .references(() => supportTickets.id, { onDelete: 'cascade' }),
    /** Exactly one author: the user, or a staff member. */
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    staffId: uuid('staff_id').references(() => staffAccounts.id),
    body: text('body').notNull(),
    /** Internal notes are visible to staff only. */
    internal: boolean('internal').notNull().default(false),
    attachments: jsonb('attachments').$type<string[]>().notNull().default([]),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [index('support_messages_ticket_idx').on(t.ticketId, t.createdAt)],
);
