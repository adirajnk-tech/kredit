import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { tstz } from './_columns.js';
import { staffAccounts } from './staff.js';
import { users } from './users.js';

/**
 * Verification checks behind the badges. No ID number or ID image is ever stored: `id_seen` only
 * records that a field agent saw a government ID in person. Selfies and police certificates are
 * photos in storage, referenced by URL, and are deleted with the account.
 */
export const verifications = pgTable(
  'verifications',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    status: text('status').notNull().default('pending'),
    evidenceUrl: text('evidence_url'),
    /** For example the police certificate number. Never an Aadhaar, PAN or voter ID number. */
    reference: text('reference'),
    note: text('note'),
    reviewedBy: uuid('reviewed_by').references(() => staffAccounts.id),
    reviewedAt: tstz('reviewed_at'),
    expiresAt: tstz('expires_at'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('verifications_user_idx').on(t.userId),
    index('verifications_status_idx').on(t.status, t.createdAt),
    check('verifications_kind_ck', sql`${t.kind} in ('selfie','id_seen','police','host_property')`),
    check('verifications_status_ck', sql`${t.status} in ('pending','approved','rejected')`),
  ],
);

/** "I know this person and their work is good." A vouch costs the voucher Karma if it turns out wrong. */
export const vouches = pgTable(
  'vouches',
  {
    id: uuid('id').primaryKey(),
    voucherId: uuid('voucher_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workerId: uuid('worker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: tstz('created_at').notNull().defaultNow(),
    revokedAt: tstz('revoked_at'),
  },
  (t) => [
    uniqueIndex('vouches_pair_uq').on(t.voucherId, t.workerId),
    index('vouches_worker_idx').on(t.workerId),
  ],
);
