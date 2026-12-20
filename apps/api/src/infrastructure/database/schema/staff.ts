import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { timestamps, tstz } from './_columns.js';

/**
 * Admin portal accounts. Completely separate from app users (`users`): different table,
 * different tokens, different URL. There is no sign-up route; rows are created only by
 * accepting an invite, and the first owner invite comes from the command line.
 */
export const staffAccounts = pgTable(
  'staff_accounts',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    role: text('role').notNull(),
    passwordHash: text('password_hash').notNull(),
    /** TOTP secret, encrypted with DATA_ENCRYPTION_KEY. */
    totpSecretEnc: text('totp_secret_enc').notNull(),
    /** Last accepted TOTP step, so a code cannot be used twice. */
    totpLastCounter: integer('totp_last_counter'),
    status: text('status').notNull().default('active'),
    failedLogins: integer('failed_logins').notNull().default(0),
    lockedUntil: tstz('locked_until'),
    lastLoginAt: tstz('last_login_at'),
    invitedBy: uuid('invited_by'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('staff_accounts_email_uq').on(t.email),
    check('staff_accounts_role_ck', sql`${t.role} in ('owner','ops','support','viewer')`),
    check('staff_accounts_status_ck', sql`${t.status} in ('active','disabled')`),
  ],
);

/** One-time invite links. Only the hash of the token is stored; links expire in 24 hours. */
export const staffInvites = pgTable(
  'staff_invites',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    role: text('role').notNull(),
    tokenHash: text('token_hash').notNull(),
    /** The 2FA secret the new member enrols, encrypted, created with the invite. */
    totpSecretEnc: text('totp_secret_enc').notNull(),
    invitedBy: uuid('invited_by').references(() => staffAccounts.id),
    expiresAt: tstz('expires_at').notNull(),
    usedAt: tstz('used_at'),
    revokedAt: tstz('revoked_at'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('staff_invites_token_uq').on(t.tokenHash),
    index('staff_invites_email_idx').on(t.email),
    check('staff_invites_role_ck', sql`${t.role} in ('owner','ops','support','viewer')`),
  ],
);

/** Signed-in admin sessions. Checked on every admin request so sign-out and disabling are instant. */
export const staffSessions = pgTable(
  'staff_sessions',
  {
    id: uuid('id').primaryKey(),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staffAccounts.id, { onDelete: 'cascade' }),
    userAgent: text('user_agent'),
    ip: text('ip'),
    expiresAt: tstz('expires_at').notNull(),
    revokedAt: tstz('revoked_at'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [index('staff_sessions_staff_idx').on(t.staffId)],
);
