import { boolean, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import { timestamps } from './_columns.js';

/** Skill and service categories. Names are stored per language: { en, hi, kok, mr }. */
export const categories = pgTable('categories', {
  slug: text('slug').primaryKey(),
  names: jsonb('names').$type<Record<string, string>>().notNull(),
  icon: text('icon').notNull(),
  /** Smallest job value (paise) that earns Karma in this category. */
  minKarmaAmountPaise: integer('min_karma_amount_paise').notNull().default(10_000),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  ...timestamps,
});
