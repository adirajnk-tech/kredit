import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AppContext } from '../../../application/context.js';
import { listCategories } from '../application/catalog.js';

export const catalogRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      '/categories',
      { schema: { tags: ['catalog'], summary: 'Active skill and service categories' } },
      async (_request, reply) => {
        reply.header('cache-control', 'public, max-age=300');
        return { items: await listCategories(ctx) };
      },
    );
  };
