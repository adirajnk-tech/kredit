import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { reportContent } from '../application/reports.js';
import { REPORT_REASONS, REPORT_TARGETS } from '../domain/report.js';

/** People flag unsafe, fake or abusive rides, skills, places, reviews and accounts. */
export const reportRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);

    app.post(
      '/reports',
      {
        schema: {
          tags: ['reports'],
          summary: 'Report something unsafe, fake or abusive. Staff review every report.',
          security: [{ bearerAuth: [] }],
          body: z.object({
            targetType: z.enum(REPORT_TARGETS),
            targetId: z.uuid(),
            reason: z.enum(REPORT_REASONS),
            details: z.string().trim().max(500).nullable().optional(),
          }),
        },
      },
      async (request, reply) => {
        const result = await reportContent(ctx, actorOf(request), request.body);
        return reply.status(result.duplicate ? 200 : 201).send(result);
      },
    );
  };
