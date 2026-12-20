import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { idParams } from '../../../shared/http/schemas.js';
import {
  getMyVerification,
  submitPoliceCertificate,
  submitSelfie,
  vouchFor,
  withdrawVouch,
} from '../application/verification.js';

/** Verification levels for workers: selfie, ID seen in person, police check, vouches. */
export const verificationRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];
    const tags = ['verification'];
    const photo = z.object({ photoUrl: z.url().max(1024) });

    app.get(
      '/me/verification',
      { schema: { tags, summary: 'My verification level, badges and checks', security } },
      async (request) => getMyVerification(ctx, actorOf(request)),
    );
    app.post(
      '/me/verification/selfie',
      {
        schema: { tags, summary: 'Send a live selfie for review', security, body: photo },
      },
      async (request, reply) =>
        reply.status(201).send(await submitSelfie(ctx, actorOf(request), request.body)),
    );
    app.post(
      '/me/verification/police',
      {
        schema: {
          tags,
          summary: 'Send a police verification certificate for review',
          security,
          body: photo.extend({ reference: z.string().trim().max(60).nullable().optional() }),
        },
      },
      async (request, reply) =>
        reply.status(201).send(await submitPoliceCertificate(ctx, actorOf(request), request.body)),
    );
    app.post(
      '/workers/:id/vouch',
      { schema: { tags, summary: 'Vouch for a worker you know', security, params: idParams } },
      async (request, reply) =>
        reply.status(201).send(await vouchFor(ctx, actorOf(request), request.params.id)),
    );
    app.delete(
      '/workers/:id/vouch',
      { schema: { tags, summary: 'Withdraw my vouch', security, params: idParams } },
      async (request, reply) => {
        await withdrawVouch(ctx, actorOf(request), request.params.id);
        return reply.status(204).send();
      },
    );
  };
