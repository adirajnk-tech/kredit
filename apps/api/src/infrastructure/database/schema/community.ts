import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { staffAccounts } from './staff.js';
import { users } from './users.js';

/**
 * Same-route travel sharing. Cost-share only: the server computes the fuel cost, so a driver
 * cannot run a taxi business through KREDIT (Motor Vehicles Act, Goa taxi permits).
 */
export const rides = pgTable(
  'rides',
  {
    id: uuid('id').primaryKey(),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => users.id),
    vehicle: text('vehicle').notNull(),
    fromLat: doublePrecision('from_lat').notNull(),
    fromLng: doublePrecision('from_lng').notNull(),
    fromLabel: text('from_label').notNull(),
    toLat: doublePrecision('to_lat').notNull(),
    toLng: doublePrecision('to_lng').notNull(),
    toLabel: text('to_label').notNull(),
    departAt: tstz('depart_at').notNull(),
    seats: integer('seats').notNull(),
    seatsTaken: integer('seats_taken').notNull().default(0),
    distanceKm: real('distance_km').notNull(),
    mileageKmpl: real('mileage_kmpl').notNull(),
    fuelPricePaise: integer('fuel_price_paise').notNull(),
    fuelCostPaise: integer('fuel_cost_paise').notNull(),
    note: text('note'),
    status: text('status').notNull().default('open'),
    completedAt: tstz('completed_at'),
    ...timestamps,
  },
  (t) => [
    index('rides_depart_idx').on(t.status, t.departAt),
    index('rides_driver_idx').on(t.driverId, t.departAt),
    check('rides_vehicle_ck', sql`${t.vehicle} in ('car','bike','scooter')`),
    check('rides_status_ck', sql`${t.status} in ('open','completed','cancelled')`),
    check(
      'rides_seats_ck',
      sql`${t.seats} between 1 and 4 and ${t.seatsTaken} between 0 and ${t.seats}`,
    ),
  ],
);

export const rideBookings = pgTable(
  'ride_bookings',
  {
    id: uuid('id').primaryKey(),
    rideId: uuid('ride_id')
      .notNull()
      .references(() => rides.id, { onDelete: 'cascade' }),
    riderId: uuid('rider_id')
      .notNull()
      .references(() => users.id),
    settle: text('settle').notNull(),
    status: text('status').notNull().default('requested'),
    sharePaise: integer('share_paise'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('ride_bookings_uq').on(t.rideId, t.riderId),
    index('ride_bookings_rider_idx').on(t.riderId),
    check('ride_bookings_settle_ck', sql`${t.settle} in ('upi','karma')`),
    check(
      'ride_bookings_status_ck',
      sql`${t.status} in ('requested','accepted','declined','cancelled','completed')`,
    ),
  ],
);

/** Skill exchange: teach or help with something for money or for Karma. */
export const skillListings = pgTable(
  'skill_listings',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    description: text('description'),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    exchange: text('exchange').notNull(),
    ratePaise: integer('rate_paise'),
    area: text('area'),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    remote: boolean('remote').notNull().default(false),
    status: text('status').notNull().default('active'),
    ...timestamps,
  },
  (t) => [
    index('skill_listings_geo_idx').on(t.status, t.lat, t.lng),
    index('skill_listings_user_idx').on(t.userId),
    check('skill_listings_exchange_ck', sql`${t.exchange} in ('money','karma','either')`),
    check('skill_listings_status_ck', sql`${t.status} in ('active','paused','hidden')`),
  ],
);

export const skillSessions = pgTable(
  'skill_sessions',
  {
    id: uuid('id').primaryKey(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => skillListings.id),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => users.id),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => users.id),
    exchange: text('exchange').notNull(),
    message: text('message').notNull(),
    status: text('status').notNull().default('requested'),
    stars: integer('stars'),
    completedAt: tstz('completed_at'),
    ...timestamps,
  },
  (t) => [
    index('skill_sessions_provider_idx').on(t.providerId, t.status),
    index('skill_sessions_learner_idx').on(t.learnerId, t.status),
    check('skill_sessions_exchange_ck', sql`${t.exchange} in ('money','karma')`),
    check(
      'skill_sessions_status_ck',
      sql`${t.status} in ('requested','accepted','declined','cancelled','completed')`,
    ),
    check('skill_sessions_stars_ck', sql`${t.stars} is null or ${t.stars} between 1 and 5`),
  ],
);

/** Hotels, homestays, restaurants and other businesses, rated by guests and by workers. */
export const places = pgTable(
  'places',
  {
    id: uuid('id').primaryKey(),
    name: text('name').notNull(),
    kind: text('kind').notNull(),
    area: text('area'),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    addedBy: uuid('added_by').references(() => users.id),
    status: text('status').notNull().default('active'),
    hiddenBy: uuid('hidden_by').references(() => staffAccounts.id),
    ...timestamps,
  },
  (t) => [
    index('places_geo_idx').on(t.status, t.lat, t.lng),
    check(
      'places_kind_ck',
      sql`${t.kind} in ('hotel','homestay','villa','restaurant','shop','other')`,
    ),
    check('places_status_ck', sql`${t.status} in ('active','hidden')`),
  ],
);

export const placeReviews = pgTable(
  'place_reviews',
  {
    id: uuid('id').primaryKey(),
    placeId: uuid('place_id')
      .notNull()
      .references(() => places.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    perspective: text('perspective').notNull(),
    stars: integer('stars').notNull(),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    comment: text('comment'),
    verifiedVisit: boolean('verified_visit').notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('place_reviews_uq').on(t.placeId, t.userId, t.perspective),
    index('place_reviews_place_idx').on(t.placeId, t.createdAt),
    check('place_reviews_perspective_ck', sql`${t.perspective} in ('guest','worker')`),
    check('place_reviews_stars_ck', sql`${t.stars} between 1 and 5`),
  ],
);

/**
 * People report a ride, skill listing, place, review or person. Staff decide; nothing is hidden
 * automatically. One open report per person per target.
 */
export const contentReports = pgTable(
  'content_reports',
  {
    id: uuid('id').primaryKey(),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => users.id),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    reason: text('reason').notNull(),
    details: text('details'),
    status: text('status').notNull().default('open'),
    resolvedBy: uuid('resolved_by').references(() => staffAccounts.id),
    resolvedAt: tstz('resolved_at'),
    resolution: text('resolution'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('content_reports_uq').on(t.reporterId, t.targetType, t.targetId),
    index('content_reports_status_idx').on(t.status, t.createdAt),
    index('content_reports_target_idx').on(t.targetType, t.targetId),
    check(
      'content_reports_target_ck',
      sql`${t.targetType} in ('ride','skill','place','place_review','user')`,
    ),
    check(
      'content_reports_reason_ck',
      sql`${t.reason} in ('unsafe','scam','fake','offensive','wrong_info','other')`,
    ),
    check(
      'content_reports_status_ck',
      sql`${t.status} in ('open','removed','dismissed','actioned')`,
    ),
  ],
);
