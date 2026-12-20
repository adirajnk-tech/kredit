import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import pg from 'pg';
import * as schema from './schema/index.js';

export type Schema = typeof schema;

/** A database handle or an open transaction. Repositories accept either. */
export type Db = PgDatabase<PgQueryResultHKT, Schema>;

export interface DatabaseHandle {
  db: Db;
  close(): Promise<void>;
  ping(): Promise<void>;
}

export function createPostgresDatabase(options: {
  url: string;
  ssl: boolean;
  poolMax: number;
}): DatabaseHandle {
  const pool = new pg.Pool({
    connectionString: options.url,
    max: options.poolMax,
    ssl: options.ssl ? { rejectUnauthorized: false } : undefined,
    idleTimeoutMillis: 30_000,
  });
  const db = drizzle(pool, { schema }) as unknown as Db;
  return {
    db,
    close: () => pool.end(),
    ping: async () => {
      await pool.query('select 1');
    },
  };
}
