import { buildApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createContext } from './container.js';
import { createPostgresDatabase } from './infrastructure/database/client.js';
import { bootstrapFirstOwner } from './modules/staff/application/staff-auth.js';

async function main() {
  const config = loadConfig();
  const database = createPostgresDatabase({
    url: config.DATABASE_URL,
    ssl: config.DATABASE_SSL,
    poolMax: config.DATABASE_POOL_MAX,
  });

  const log = (level: string) => (obj: object, msg?: string) =>
    console.log(JSON.stringify({ level, time: Date.now(), msg, ...obj }));
  const ctx = createContext(config, database.db, {
    logger: { info: log('info'), warn: log('warn') },
  });
  if (config.ADMIN_BOOTSTRAP_EMAIL) {
    const invite = await bootstrapFirstOwner(ctx, config.ADMIN_BOOTSTRAP_EMAIL);
    if (invite) {
      log('warn')(
        { email: invite.email, expiresAt: invite.expiresAt, url: invite.url },
        'First admin owner invite: open this link once, then remove ADMIN_BOOTSTRAP_EMAIL',
      );
    }
  }
  const app = await buildApp({
    ctx,
    ping: database.ping,
    corsOrigins: [...config.CORS_ORIGINS, new URL(config.ADMIN_PORTAL_URL).origin],
    rateLimitPerMinute: config.RATE_LIMIT_PER_MINUTE,
    authRateLimitPerMinute: config.AUTH_RATE_LIMIT_PER_MINUTE,
    cronSecret: config.CRON_SECRET,
    logger: {
      level: config.LOG_LEVEL,
      redact: ['req.headers.authorization', 'req.headers["x-cron-secret"]'],
      ...(config.NODE_ENV === 'development' ? { transport: { target: 'pino-pretty' } } : {}),
    },
  });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down');
    await app.close();
    await database.close();
    process.exit(0);
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));

  await app.listen({ host: config.HOST, port: config.PORT });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
