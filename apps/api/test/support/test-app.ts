import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import pg from 'pg';
import { buildApp } from '../../src/app.js';
import type { AppConfig } from '../../src/config/env.js';
import { loadConfig } from '../../src/config/env.js';
import { createContext } from '../../src/container.js';
import type { Db } from '../../src/infrastructure/database/client.js';
import { MIGRATIONS_FOLDER } from '../../src/infrastructure/database/migrate.js';
import * as schema from '../../src/infrastructure/database/schema/index.js';
import { seedReferenceData } from '../../src/infrastructure/database/seed.js';
import { LogNotifier } from '../../src/modules/notifications/infrastructure/notifiers.js';
import type { FileStorage } from '../../src/modules/uploads/application/uploads.js';
import { FixedClock } from '../../src/shared/domain/clock.js';

class FakeStorage implements FileStorage {
  readonly enabled = true;
  owns(url: string) {
    return url.startsWith('https://storage.test/');
  }
  async createUpload(path: string, contentType: string) {
    return {
      uploadUrl: `https://storage.test/upload/${path}`,
      headers: { 'content-type': contentType },
      publicUrl: `https://storage.test/${path}`,
      expiresInSeconds: 7200,
    };
  }
}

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
 * A fresh database for one test file.
 * Default: in-memory Postgres (PGlite) - real SQL and migrations, no Docker needed.
 * With TEST_DATABASE_URL set (CI does this), a throwaway database on a real Postgres server,
 * which also exercises the production driver, row locks and connection pooling.
 */
async function createTestDatabase(): Promise<{
  db: Db;
  ping: () => Promise<void>;
  close: () => Promise<void>;
}> {
  const serverUrl = process.env.TEST_DATABASE_URL;
  if (!serverUrl) {
    const client = new PGlite();
    await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_FOLDER });
    return {
      db: drizzle(client, { schema }) as unknown as Db,
      ping: async () => {
        await client.query('select 1');
      },
      close: () => client.close(),
    };
  }
  const name = `kredit_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const admin = new pg.Client({ connectionString: serverUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 5 });
  await migratePg(drizzlePg(pool), { migrationsFolder: MIGRATIONS_FOLDER });
  return {
    db: drizzlePg(pool, { schema }) as unknown as Db,
    ping: async () => {
      await pool.query('select 1');
    },
    close: async () => {
      await pool.end();
      const cleanup = new pg.Client({ connectionString: serverUrl });
      await cleanup.connect();
      await cleanup.query(`drop database if exists ${name}`);
      await cleanup.end();
    },
  };
}

export async function createTestApp(start = new Date('2026-12-21T04:30:00Z')) {
  const database = await createTestDatabase();
  const { db } = database;
  await seedReferenceData(db);

  const clock = new FixedClock(start);
  const notifier = new LogNotifier();
  const storage = new FakeStorage();
  const ctx = createContext(TEST_CONFIG, db, { clock, notifier, storage });
  const app = await buildApp({
    ctx,
    ping: database.ping,
    corsOrigins: [],
    rateLimitPerMinute: 10_000,
    authRateLimitPerMinute: 10_000,
    cronSecret: TEST_CONFIG.CRON_SECRET,
    exposeDocs: true,
  });
  await app.ready();

  return {
    app,
    db,
    ctx,
    clock,
    notifier,
    async close() {
      await app.close();
      await database.close();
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

/**
 * Signs in with a dev token. By default the person also confirms they are 18+ (needed to post
 * or take jobs); pass `{ adult: false }` to test the age gate itself.
 */
export async function signInAs(
  t: TestApp,
  phone: string,
  fingerprint = `device-${phone}`,
  opts: { adult?: boolean } = {},
) {
  const res = await client(t).post('/v1/auth/sign-in', {
    idToken: `dev:${phone}`,
    device: { fingerprint, platform: 'android' },
  });
  if (res.status !== 200) throw new Error(`sign-in failed: ${JSON.stringify(res.body)}`);
  const http = client(t, res.body.accessToken);
  if (opts.adult !== false) {
    const adult = await http.patch('/v1/me', { birthYear: 1994, confirmAdult: true });
    if (adult.status !== 200)
      throw new Error(`age confirmation failed: ${JSON.stringify(adult.body)}`);
  }
  return { ...res.body, http } as {
    accessToken: string;
    refreshToken: string;
    user: { id: string };
    http: ReturnType<typeof client>;
  };
}
