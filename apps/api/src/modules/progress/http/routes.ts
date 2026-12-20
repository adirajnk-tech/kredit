import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { getMyProgress } from '../application/progress.js';

export const progressRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      '/me/progress',
      {
        onRequest: app.authenticate,
        schema: {
          tags: ['me'],
          summary: 'My level, badges, weekly streak and quests',
          security: [{ bearerAuth: [] }],
        },
      },
      async (request) => getMyProgress(ctx, actorOf(request)),
    );
  };
