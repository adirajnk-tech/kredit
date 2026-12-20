import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { createPostgresDatabase, type Db } from './client.js';
import { categories } from './schema/index.js';
import { CATEGORY_SEED } from './seed-data.js';

/** Idempotent reference-data seed. Safe to run on every deploy. */
export async function seedReferenceData(db: Db) {
  await db
    .insert(categories)
    .values(
      CATEGORY_SEED.map((c, i) => ({
        slug: c.slug,
        icon: c.icon,
        names: c.names,
        minKarmaAmountPaise: c.minKarmaAmountPaise ?? 10_000,
        sortOrder: i,
      })),
    )
    .onConflictDoUpdate({
      target: categories.slug,
      set: {
        names: sql`excluded.names`,
        icon: sql`excluded.icon`,
        sortOrder: sql`excluded.sort_order`,
        updatedAt: sql`now()`,
      },
    });
  return CATEGORY_SEED.length;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const database = createPostgresDatabase({
    url,
    ssl: process.env.DATABASE_SSL === 'true',
    poolMax: 1,
  });
  try {
    console.log(`Seeded ${await seedReferenceData(database.db)} categories`);
  } finally {
    await database.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
