import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { presentMe } from '../../../shared/http/presenters.js';
import { refreshSession, signIn, signOut } from '../application/auth.js';

const tokensResponse = (result: Awaited<ReturnType<typeof refreshSession>>) => ({
  accessToken: result.accessToken,
  accessTokenExpiresIn: result.accessTokenExpiresIn,
  refreshToken: result.refreshToken,
  refreshTokenExpiresAt: result.refreshTokenExpiresAt,
  user: presentMe(result.user),
});

export const identityRoutes =
  (ctx: AppContext, authRateLimitPerMinute: number): FastifyPluginAsyncZod =>
  async (app) => {
    const authLimit = { rateLimit: { max: authRateLimitPerMinute, timeWindow: '1 minute' } };

    app.post(
      '/auth/sign-in',
      {
        config: authLimit,
        schema: {
          tags: ['auth'],
          summary: 'Exchange a Firebase ID token (phone OTP or Google) for KREDIT tokens',
          body: z.object({
            idToken: z.string().min(10).max(4096),
            device: z
              .object({
                fingerprint: z.string().min(8).max(256),
                platform: z.enum(['android', 'ios', 'web']).optional(),
                pushToken: z.string().max(512).optional(),
              })
              .optional(),
          }),
        },
      },
      async (request) => {
        const result = await signIn(ctx, {
          idToken: request.body.idToken,
          device: request.body.device,
          userAgent: request.headers['user-agent'] ?? null,
        });
        return { ...tokensResponse(result), isNewUser: result.isNewUser };
      },
    );

    app.post(
      '/auth/refresh',
      {
        config: authLimit,
        schema: {
          tags: ['auth'],
          summary: 'Rotate a refresh token',
          body: z.object({ refreshToken: z.string().min(20).max(256) }),
        },
      },
      async (request) =>
        tokensResponse(
          await refreshSession(ctx, {
            refreshToken: request.body.refreshToken,
            userAgent: request.headers['user-agent'] ?? null,
          }),
        ),
    );

    app.post(
      '/auth/sign-out',
      {
        onRequest: app.authenticate,
        schema: {
          tags: ['auth'],
          summary: 'Revoke this session, or every session with everywhere=true',
          security: [{ bearerAuth: [] }],
          body: z.object({
            refreshToken: z.string().min(20).max(256),
            everywhere: z.boolean().default(false),
          }),
        },
      },
      async (request, reply) => {
        await signOut(ctx, { ...request.body, userId: actorOf(request).userId });
        return reply.status(204).send();
      },
    );
  };
