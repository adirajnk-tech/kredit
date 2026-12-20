import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { idParams } from '../../../shared/http/schemas.js';
import { getTaskRatings, submitRating } from '../application/ratings.js';

export const ratingRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];
    const tags = ['ratings'];

    app.post(
      '/tasks/:id/ratings',
      {
        schema: {
          tags,
          summary: 'Rate the other side of a paid task (hidden until both rate or 48 hours pass)',
          security,
          params: idParams,
          body: z.object({
            stars: z.number().int().min(1).max(5),
            tags: z.array(z.string().max(40)).max(8).optional(),
            comment: z.string().trim().max(500).nullable().optional(),
          }),
        },
      },
      async (request, reply) =>
        reply
          .status(201)
          .send(await submitRating(ctx, actorOf(request), request.params.id, request.body)),
    );

    app.get(
      '/tasks/:id/ratings',
      { schema: { tags, summary: 'Ratings on a task I am part of', security, params: idParams } },
      async (request) => ({
        items: await getTaskRatings(ctx, actorOf(request), request.params.id),
      }),
    );
  };
