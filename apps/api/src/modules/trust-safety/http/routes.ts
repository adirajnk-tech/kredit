import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { idParams } from '../../../shared/http/schemas.js';
import { raiseDispute } from '../application/disputes.js';

const DISPUTE_KINDS = ['payment_not_received', 'quality', 'no_show', 'safety', 'other'] as const;

export const disputeRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.post(
      '/tasks/:id/disputes',
      {
        onRequest: app.authenticate,
        schema: {
          tags: ['disputes'],
          summary: 'Raise a dispute on a task (within 48 hours)',
          security: [{ bearerAuth: [] }],
          params: idParams,
          body: z.object({
            kind: z.enum(DISPUTE_KINDS),
            description: z.string().trim().min(10).max(2000),
          }),
        },
      },
      async (request, reply) =>
        reply
          .status(201)
          .send(await raiseDispute(ctx, actorOf(request), request.params.id, request.body)),
    );
  };
