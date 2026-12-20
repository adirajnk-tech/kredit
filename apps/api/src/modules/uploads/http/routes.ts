import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { requestUpload, UPLOAD_POLICY } from '../application/uploads.js';

export const uploadRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.post(
      '/uploads',
      {
        onRequest: app.authenticate,
        config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
        schema: {
          tags: ['uploads'],
          summary: 'Get a signed URL to upload a photo directly to storage',
          security: [{ bearerAuth: [] }],
          body: z.object({
            purpose: z.enum(UPLOAD_POLICY.purposes),
            contentType: z.string().max(40),
          }),
        },
      },
      async (request) => requestUpload(ctx, actorOf(request), request.body),
    );
  };
