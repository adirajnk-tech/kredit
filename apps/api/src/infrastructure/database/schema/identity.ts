import { index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { tstz } from './_columns.js';
import { users } from './users.js';

/**
 * Refresh-token sessions. Tokens rotate on every use; a reused token revokes its whole
 * family, which cuts off a stolen token.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    familyId: uuid('family_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    userAgent: text('user_agent'),
    expiresAt: tstz('expires_at').notNull(),
    rotatedAt: tstz('rotated_at'),
    revokedAt: tstz('revoked_at'),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('sessions_token_hash_uq').on(t.tokenHash),
    index('sessions_family_idx').on(t.familyId),
    index('sessions_user_idx').on(t.userId),
  ],
);

/**
 * One-time sign-in handoffs from the website to the Android app (PKCE, RFC 7636 style).
 * The browser proves the phone or Google account and gets a short code; only the app that
 * holds the matching verifier can redeem it. Rows live two minutes; the identity is encrypted.
 */
export const authHandoffs = pgTable(
  'auth_handoffs',
  {
    id: uuid('id').primaryKey(),
    codeHash: text('code_hash').notNull(),
    codeChallenge: text('code_challenge').notNull(),
    identityEnc: text('identity_enc').notNull(),
    expiresAt: tstz('expires_at').notNull(),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('auth_handoffs_code_uq').on(t.codeHash),
    index('auth_handoffs_expiry_idx').on(t.expiresAt),
  ],
);
