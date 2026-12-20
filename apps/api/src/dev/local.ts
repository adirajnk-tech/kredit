/**
 * Runs the whole API on your computer with no Docker and no cloud account:
 * an embedded Postgres (PGlite) stored in apps/api/.local-db, migrated and seeded on start.
 *
 *   pnpm --filter @kredit/api dev:local
 *
 * The first start prints a one-time owner invite link for the admin portal.
 * For development only: production always uses a real Postgres server.
 */
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { createContext } from '../container.js';
import type { Db } from '../infrastructure/database/client.js';
import { MIGRATIONS_FOLDER } from '../infrastructure/database/migrate.js';
import * as schema from '../infrastructure/database/schema/index.js';
import { seedReferenceData } from '../infrastructure/database/seed.js';
import { createInvite } from '../modules/staff/application/staff-auth.js';

async function main() {
  const config = loadConfig({
    NODE_ENV: 'development',
    DATABASE_URL: 'pglite://local',
    JWT_SECRET: 'local-dev-secret-local-dev-secret-0001',
    HASH_PEPPER: 'local-dev-pepper-local-dev-pepper-0001',
    AUTH_DEV_LOGIN: 'true',
    CRON_SECRET: 'local-dev-cron-secret',
    ...process.env,
  });
  if (config.NODE_ENV === 'production') throw new Error('dev:local is for development only');

  const dataDir = process.env.LOCAL_DB_DIR ?? '.local-db';
  const client = new PGlite(dataDir);
  await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
  const db = drizzle(client, { schema }) as unknown as Db;
  await seedReferenceData(db);

  const ctx = createContext(config, db);
  const app = await buildApp({
    ctx,
    ping: async () => {
      await client.query('select 1');
    },
    corsOrigins: [...config.CORS_ORIGINS, new URL(config.ADMIN_PORTAL_URL).origin],
    rateLimitPerMinute: config.RATE_LIMIT_PER_MINUTE,
    authRateLimitPerMinute: 60,
    cronSecret: config.CRON_SECRET,
    logger: { level: 'warn' },
  });
  await app.listen({ host: '127.0.0.1', port: config.PORT });

  console.log(`\nKREDIT API running at http://localhost:${config.PORT} (docs: /docs)`);
  console.log(`Local database: ${path.resolve(dataDir)}`);
  if ((await ctx.repos.staff.countActiveOwners()) === 0) {
    const invite = await createInvite(ctx, null, { email: 'owner@kredit.local', role: 'owner' });
    console.log(
      `\nNo admin yet. Open this link to create the first owner (valid 24 hours):\n  ${invite.url}\n`,
    );
  }

  const stop = async () => {
    await app.close();
    await client.close();
    process.exit(0);
  };
  process.once('SIGINT', () => void stop());
  process.once('SIGTERM', () => void stop());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
