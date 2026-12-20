import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  real,
  text,
  uuid,
} from 'drizzle-orm/pg-core';
import { timestamps, tstz } from './_columns.js';
import { users } from './users.js';

/** Community events run by leaders (clean-ups, beach drives, society work). */
export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey(),
    leaderId: uuid('leader_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    description: text('description'),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    addressText: text('address_text'),
    startsAt: tstz('starts_at').notNull(),
    endsAt: tstz('ends_at').notNull(),
    capacity: integer('capacity').notNull(),
    karmaPerPerson: integer('karma_per_person').notNull(),
    status: text('status').notNull().default('scheduled'),
    completedAt: tstz('completed_at'),
    ...timestamps,
  },
  (t) => [
    index('events_time_idx').on(t.startsAt),
    index('events_geo_idx').on(t.lat, t.lng),
    check('events_status_ck', sql`${t.status} in ('scheduled','completed','cancelled')`),
    check('events_capacity_ck', sql`${t.capacity} between 1 and 500`),
    check('events_karma_ck', sql`${t.karmaPerPerson} between 1 and 20`),
  ],
);

export const eventAttendance = pgTable(
  'event_attendance',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    joinedAt: tstz('joined_at').notNull(),
    checkedInAt: tstz('checked_in_at'),
    checkInDistanceM: real('check_in_distance_m'),
    checkedOutAt: tstz('checked_out_at'),
    /** Set by the leader when completing the event: true attended, false no-show. */
    confirmed: boolean('confirmed'),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.userId] }),
    index('event_attendance_user_idx').on(t.userId),
  ],
);
