import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { timestamps, tstz } from './_columns.js';

/** One row per person. Roles are additive: the same account can hire and work. */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    /** Firebase Auth uid, the external identity the person signed in with. */
    authSubject: text('auth_subject').notNull(),
    phoneE164: text('phone_e164'),
    /** HMAC of the phone number, matched against contact hashes for trust links. */
    phoneHash: text('phone_hash'),
    email: text('email'),
    displayName: text('display_name'),
    photoUrl: text('photo_url'),
    language: text('language').notNull().default('en'),
    area: text('area'),
    homeLat: doublePrecision('home_lat'),
    homeLng: doublePrecision('home_lng'),
    roles: text('roles').array().notNull().default(sql`ARRAY['customer']::text[]`),
    status: text('status').notNull().default('active'),
    /** Set by an admin while a Karma review is open. Frozen workers are hidden from matching. */
    karmaFrozen: boolean('karma_frozen').notNull().default(false),
    /** Year of birth only (never the full date): enough to keep KREDIT 18+ (DPDP: no children's data). */
    birthYear: integer('birth_year'),
    /** When the person confirmed they are 18 or older. Required before hiring or working. */
    adultDeclaredAt: tstz('adult_declared_at'),
    /** Last sign-in or token refresh. Accounts idle for a year are erased (DPDP Rules 2025). */
    lastActiveAt: tstz('last_active_at'),
    inactivityWarnedAt: tstz('inactivity_warned_at'),
    /** Someone to alert from the SOS button. The number is encrypted (DATA_ENCRYPTION_KEY). */
    emergencyContactName: text('emergency_contact_name'),
    emergencyContactEnc: text('emergency_contact_enc'),
    deletedAt: tstz('deleted_at'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('users_auth_subject_uq').on(t.authSubject),
    uniqueIndex('users_phone_uq').on(t.phoneE164),
    uniqueIndex('users_email_uq').on(t.email),
    index('users_phone_hash_idx').on(t.phoneHash),
    check('users_status_ck', sql`${t.status} in ('active','suspended','deleted')`),
  ],
);

export const workerProfiles = pgTable(
  'worker_profiles',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    headline: text('headline'),
    bio: text('bio'),
    skills: text('skills').array().notNull().default(sql`ARRAY[]::text[]`),
    radiusKm: integer('radius_km').notNull().default(5),
    isAvailable: boolean('is_available').notNull().default(false),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    /** The worker's UPI ID. One UPI ID can belong to only one worker (anti-gaming rule). */
    upiVpa: text('upi_vpa'),
    yearsExperience: integer('years_experience'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('worker_profiles_upi_uq').on(t.upiVpa),
    index('worker_profiles_geo_idx').on(t.lat, t.lng),
    check('worker_profiles_radius_ck', sql`${t.radiusKm} between 1 and 50`),
  ],
);

/** Device fingerprints, used to spot two "different" people on one phone. */
export const devices = pgTable(
  'devices',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    fingerprintHash: text('fingerprint_hash').notNull(),
    platform: text('platform'),
    pushToken: text('push_token'),
    firstSeenAt: tstz('first_seen_at').notNull().defaultNow(),
    lastSeenAt: tstz('last_seen_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('devices_user_fingerprint_uq').on(t.userId, t.fingerprintHash),
    index('devices_fingerprint_idx').on(t.fingerprintHash),
  ],
);

/** DPDP consent ledger: every grant and withdrawal is a new row. */
export const consents = pgTable(
  'consents',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull(),
    version: text('version').notNull(),
    granted: boolean('granted').notNull(),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [index('consents_user_purpose_idx').on(t.userId, t.purpose, t.createdAt)],
);

/** Peppered hashes of the phone numbers in a user's contacts. Raw numbers are never stored. */
export const contactHashes = pgTable(
  'contact_hashes',
  {
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    phoneHash: text('phone_hash').notNull(),
    createdAt: tstz('created_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.ownerId, t.phoneHash] }),
    index('contact_hashes_hash_idx').on(t.phoneHash),
  ],
);
