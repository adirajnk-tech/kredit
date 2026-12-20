import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { timestamps, tstz } from './_columns.js';
import { tasks } from './jobs.js';
import { users } from './users.js';

/**
 * Pilot payments: the customer pays the worker's UPI ID directly and records the UPI
 * reference (UTR). The worker confirms receipt. Only confirmed payments earn Karma.
 * A gateway provider (Razorpay Route) can later write to the same table.
 */
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id),
    payerId: uuid('payer_id')
      .notNull()
      .references(() => users.id),
    payeeId: uuid('payee_id')
      .notNull()
      .references(() => users.id),
    amountPaise: integer('amount_paise').notNull(),
    method: text('method').notNull().default('upi_direct'),
    upiReference: text('upi_reference').notNull(),
    payerVpa: text('payer_vpa'),
    status: text('status').notNull().default('reported'),
    reportedAt: tstz('reported_at').notNull().defaultNow(),
    confirmedAt: tstz('confirmed_at'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('payments_task_uq').on(t.taskId),
    uniqueIndex('payments_upi_reference_uq').on(t.upiReference),
    index('payments_payee_idx').on(t.payeeId, t.confirmedAt),
    check('payments_status_ck', sql`${t.status} in ('reported','confirmed','disputed','rejected')`),
    check('payments_method_ck', sql`${t.method} in ('upi_direct','gateway')`),
    check('payments_amount_ck', sql`${t.amountPaise} > 0`),
  ],
);
