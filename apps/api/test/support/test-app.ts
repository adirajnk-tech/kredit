import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { buildApp } from '../../src/app.js';
import type { AppConfig } from '../../src/config/env.js';
import { loadConfig } from '../../src/config/env.js';
import { createContext } from '../../src/container.js';
import type { Db } from '../../src/infrastructure/database/client.js';
import { MIGRATIONS_FOLDER } from '../../src/infrastructure/database/migrate.js';
import * as schema from '../../src/infrastructure/database/schema/index.js';
import { seedReferenceData } from '../../src/infrastructure/database/seed.js';
import { FixedClock } from '../../src/shared/domain/clock.js';

export const TEST_CONFIG: AppConfig = loadConfig({
  NODE_ENV: 'test',
  DATABASE_URL: 'pglite://memory',
  JWT_SECRET: 'test-secret-test-secret-test-secret-123',
  HASH_PEPPER: 'test-pepper-test-pepper-test-pepper-123',
  AUTH_DEV_LOGIN: 'true',
  CRON_SECRET: 'test-cron-secret-123',
  RATE_LIMIT_PER_MINUTE: '10000',
});

/**
 * A full API on an in-memory Postgres (PGlite): real SQL, real migrations, no Docker needed.
 */
export async function createTestApp(start = new Date('2026-12-21T04:30:00Z')) {
  const client = new PGlite();
  const db = drizzle(client, { schema }) as unknown as Db;
  await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
  await seedReferenceData(db);

  const clock = new FixedClock(start);
  const ctx = createContext(TEST_CONFIG, db, clock);
  const app = await buildApp({
    ctx,
    ping: async () => {
      await client.query('select 1');
    },
    corsOrigins: [],
    rateLimitPerMinute: 10_000,
    cronSecret: TEST_CONFIG.CRON_SECRET,
    exposeDocs: true,
  });
  await app.ready();

  return {
    app,
    db,
    ctx,
    clock,
    async close() {
      await app.close();
      await client.close();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

/** Thin HTTP client over `app.inject` that remembers a user's access token. */
export function client(t: TestApp, token?: string) {
  const call = async (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    body?: unknown,
  ) => {
    const res = await t.app.inject({
      method,
      url,
      payload: body as Record<string, unknown> | undefined,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    return { status: res.statusCode, body: res.body ? res.json() : null };
  };
  return {
    get: (url: string) => call('GET', url),
    post: (url: string, body: unknown = {}) => call('POST', url, body),
    put: (url: string, body: unknown) => call('PUT', url, body),
    patch: (url: string, body: unknown) => call('PATCH', url, body),
    delete: (url: string) => call('DELETE', url),
  };
}

export async function signInAs(t: TestApp, phone: string, fingerprint = `device-${phone}`) {
  const res = await client(t).post('/v1/auth/sign-in', {
    idToken: `dev:${phone}`,
    device: { fingerprint, platform: 'android' },
  });
  if (res.status !== 200) throw new Error(`sign-in failed: ${JSON.stringify(res.body)}`);
  return { ...res.body, http: client(t, res.body.accessToken) } as {
    accessToken: string;
    refreshToken: string;
    user: { id: string };
    http: ReturnType<typeof client>;
  };
}
