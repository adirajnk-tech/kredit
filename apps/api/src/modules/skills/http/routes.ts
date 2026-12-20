import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { geoPointSchema, idParams } from '../../../shared/http/schemas.js';
import {
  cancelSession,
  completeSession,
  createListing,
  listMySkills,
  requestSession,
  respondToSession,
  searchSkills,
  updateListing,
} from '../application/skills.js';

const listingBody = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().max(1000).nullable().optional(),
  tags: z.array(z.string().max(30)).max(8).optional(),
  exchange: z.enum(['money', 'karma', 'either']),
  ratePaise: z.number().int().min(5_000).max(500_000).nullable().optional(),
  location: geoPointSchema,
  area: z.string().trim().max(120).nullable().optional(),
  remote: z.boolean().optional(),
});

/** Skill exchange and freelance help, for money or for Karma. */
export const skillRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];
    const tags = ['skills'];

    app.post(
      '/skills',
      {
        schema: {
          tags,
          summary: 'List a skill I can teach or help with',
          security,
          body: listingBody,
        },
      },
      async (request, reply) =>
        reply.status(201).send(await createListing(ctx, actorOf(request), request.body)),
    );
    app.patch(
      '/skills/:id',
      {
        schema: {
          tags,
          summary: 'Edit, pause or resume my listing',
          security,
          params: idParams,
          body: listingBody
            .omit({ location: true })
            .partial()
            .extend({ status: z.enum(['active', 'paused']).optional() }),
        },
      },
      async (request) => updateListing(ctx, actorOf(request), request.params.id, request.body),
    );
    app.get(
      '/skills',
      {
        schema: {
          tags,
          summary: 'Find people nearby who can help or teach',
          security,
          querystring: z.object({
            lat: z.coerce.number().min(6).max(38),
            lng: z.coerce.number().min(68).max(98),
            q: z.string().trim().max(60).optional(),
            exchange: z.enum(['money', 'karma']).optional(),
          }),
        },
      },
      async (request) => ({
        items: await searchSkills(ctx, actorOf(request), {
          near: { lat: request.query.lat, lng: request.query.lng },
          q: request.query.q,
          exchange: request.query.exchange,
        }),
      }),
    );
    app.get(
      '/skills/mine',
      { schema: { tags, summary: 'My listings and sessions', security } },
      async (request) => listMySkills(ctx, actorOf(request)),
    );
    app.post(
      '/skills/:id/request',
      {
        schema: {
          tags,
          summary: 'Ask this person for help',
          security,
          params: idParams,
          body: z.object({
            exchange: z.enum(['money', 'karma']),
            message: z.string().trim().min(5).max(500),
          }),
        },
      },
      async (request, reply) =>
        reply
          .status(201)
          .send(await requestSession(ctx, actorOf(request), request.params.id, request.body)),
    );
    for (const [action, accept] of [
      ['accept', true],
      ['decline', false],
    ] as const) {
      app.post(
        `/skill-sessions/:id/${action}`,
        { schema: { tags, summary: `Helper ${action}s a request`, security, params: idParams } },
        async (request) => respondToSession(ctx, actorOf(request), request.params.id, accept),
      );
    }
    app.post(
      '/skill-sessions/:id/cancel',
      { schema: { tags, summary: 'Cancel a session', security, params: idParams } },
      async (request) => cancelSession(ctx, actorOf(request), request.params.id),
    );
    app.post(
      '/skill-sessions/:id/complete',
      {
        schema: {
          tags,
          summary: 'Learner confirms the session happened and rates it',
          security,
          params: idParams,
          body: z.object({ stars: z.number().int().min(1).max(5) }),
        },
      },
      async (request) =>
        completeSession(ctx, actorOf(request), request.params.id, request.body.stars),
    );
  };
