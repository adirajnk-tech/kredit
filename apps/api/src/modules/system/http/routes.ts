import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppContext } from '../../../application/context.js';
import { UnauthenticatedError } from '../../../shared/domain/errors.js';
import { safeEqual } from '../../../shared/security/crypto.js';
import { expireOffers } from '../../jobs/application/tasks.js';
import { detectCollusion, detectVolumeAnomalies } from '../../trust-safety/application/risk.js';
import { sweepInactiveAccounts } from '../../users/application/privacy.js';

/** Liveness and readiness probes for the host platform. */
export const healthRoutes =
  (deps: { ping: () => Promise<void>; version: string }): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      '/health/live',
      { schema: { tags: ['system'], summary: 'Process is up' } },
      async () => ({
        status: 'ok',
        version: deps.version,
      }),
    );
    app.get(
      '/health/ready',
      { schema: { tags: ['system'], summary: 'Database is reachable' } },
      async (_req, reply) => {
        try {
          await deps.ping();
          return { status: 'ok' };
        } catch {
          return reply.status(503).send({ status: 'unavailable' });
        }
      },
    );
  };

/**
 * Scheduled maintenance, called by a GitHub Actions cron with `x-cron-secret`.
 * Free-tier hosts have no built-in scheduler, so the job runs over HTTP.
 */
export const internalRoutes =
  (ctx: AppContext, cronSecret: string | undefined): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', async (request) => {
      const provided = request.headers['x-cron-secret'];
      if (!cronSecret || typeof provided !== 'string' || !safeEqual(provided, cronSecret)) {
        throw new UnauthenticatedError('Invalid cron secret');
      }
    });
    app.post(
      '/jobs/expire-offers',
      { schema: { tags: ['system'], summary: 'Expire stale offers and reopen tasks', hide: true } },
      async () => expireOffers(ctx),
    );
    app.post(
      '/jobs/detect-collusion',
      { schema: { tags: ['system'], summary: 'Nightly collusion ring detection', hide: true } },
      async () => detectCollusion(ctx),
    );
    app.post(
      '/jobs/sweep-inactive-accounts',
      {
        schema: {
          tags: ['system'],
          summary: 'Warn, then erase long-inactive accounts',
          hide: true,
        },
      },
      async () => sweepInactiveAccounts(ctx),
    );
    app.post(
      '/jobs/detect-volume-anomalies',
      { schema: { tags: ['system'], summary: 'Nightly volume anomaly detection', hide: true } },
      async () => detectVolumeAnomalies(ctx),
    );
  };
