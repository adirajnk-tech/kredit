import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { idParams } from '../../../shared/http/schemas.js';
import { listReceivedRatings } from '../../ratings/application/ratings.js';
import { getMyKarma, getPublicWorkerCard, getWorkPassport } from '../application/karma.js';

/** Private Karma views for the signed-in user. */
export const karmaRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    const security = [{ bearerAuth: [] }];

    app.get(
      '/me/karma',
      {
        onRequest: app.authenticate,
        schema: {
          tags: ['karma'],
          summary: 'My 30-day Karma with every event explained in plain words',
          security,
        },
      },
      async (request) => getMyKarma(ctx, actorOf(request).userId),
    );

    app.get(
      '/me/passport',
      {
        onRequest: app.authenticate,
        schema: { tags: ['karma'], summary: 'My lifetime Work Passport', security },
      },
      async (request) => getWorkPassport(ctx, actorOf(request).userId),
    );
  };

/** Public, shareable worker card. No authentication; no phone, earnings or exact location. */
export const publicRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      '/public/workers/:id',
      {
        schema: {
          tags: ['public'],
          summary: 'Public Karma card for a worker (shareable link)',
          params: idParams,
        },
      },
      async (request, reply) => {
        reply.header('cache-control', 'public, max-age=60');
        const [card, ratings] = await Promise.all([
          getPublicWorkerCard(ctx, request.params.id),
          listReceivedRatings(ctx, request.params.id, 10),
        ]);
        return {
          ...card,
          recentRatings: ratings.filter((r) => r.direction === 'customer_to_worker'),
        };
      },
    );
  };
