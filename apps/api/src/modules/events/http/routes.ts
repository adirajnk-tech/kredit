import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { deviceLocationSchema, geoPointSchema, idParams } from '../../../shared/http/schemas.js';
import {
  cancelEvent,
  checkIn,
  completeEvent,
  createEvent,
  getCheckInCodes,
  getEvent,
  joinEvent,
  leaveEvent,
  listMyEvents,
  listNearbyEvents,
} from '../application/events.js';

export const eventRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];
    const tags = ['events'];

    app.post(
      '/events',
      {
        schema: {
          tags,
          summary: 'Create a community event (leader)',
          security,
          body: z.object({
            title: z.string().trim().min(3).max(120),
            description: z.string().trim().max(2000).nullable().optional(),
            location: geoPointSchema,
            addressText: z.string().trim().max(300).nullable().optional(),
            startsAt: z.coerce.date(),
            endsAt: z.coerce.date(),
            capacity: z.number().int().min(1).max(500),
            karmaPerPerson: z.number().int().min(1).max(20),
          }),
        },
      },
      async (request, reply) =>
        reply.status(201).send(await createEvent(ctx, actorOf(request), request.body)),
    );

    app.get(
      '/events',
      {
        schema: {
          tags,
          summary: 'Upcoming events near a place',
          security,
          querystring: z.object({
            lat: z.coerce.number().min(6).max(38),
            lng: z.coerce.number().min(68).max(98),
            radiusKm: z.coerce.number().min(1).max(50).default(10),
          }),
        },
      },
      async (request) => ({
        items: await listNearbyEvents(ctx, {
          location: { lat: request.query.lat, lng: request.query.lng },
          radiusKm: request.query.radiusKm,
        }),
      }),
    );

    app.get(
      '/events/mine',
      { schema: { tags, summary: 'Events I lead or joined', security } },
      async (request) => listMyEvents(ctx, actorOf(request)),
    );

    app.get(
      '/events/:id',
      { schema: { tags, summary: 'Event details', security, params: idParams } },
      async (request) => getEvent(ctx, actorOf(request), request.params.id),
    );

    app.post(
      '/events/:id/join',
      { schema: { tags, summary: 'Join an event', security, params: idParams } },
      async (request) => joinEvent(ctx, actorOf(request), request.params.id),
    );

    app.post(
      '/events/:id/leave',
      {
        schema: { tags, summary: 'Leave an event before checking in', security, params: idParams },
      },
      async (request, reply) => {
        await leaveEvent(ctx, actorOf(request), request.params.id);
        return reply.status(204).send();
      },
    );

    app.get(
      '/events/:id/codes',
      {
        schema: {
          tags,
          summary: 'Rotating QR check-in and check-out codes (leader)',
          security,
          params: idParams,
        },
      },
      async (request) => getCheckInCodes(ctx, actorOf(request), request.params.id),
    );

    app.post(
      '/events/:id/check-in',
      {
        config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
        schema: {
          tags,
          summary: 'Check in or out with the scanned code and GPS',
          security,
          params: idParams,
          body: z.object({
            code: z.string().min(6).max(20),
            location: deviceLocationSchema,
            direction: z.enum(['in', 'out']).default('in'),
          }),
        },
      },
      async (request) => checkIn(ctx, actorOf(request), request.params.id, request.body),
    );

    app.post(
      '/events/:id/complete',
      {
        schema: {
          tags,
          summary: 'Close the event and award event Karma (leader)',
          security,
          params: idParams,
          body: z.object({ absentUserIds: z.array(z.uuid()).max(500).default([]) }),
        },
      },
      async (request) => completeEvent(ctx, actorOf(request), request.params.id, request.body),
    );

    app.post(
      '/events/:id/cancel',
      {
        schema: { tags, summary: 'Cancel an event (leader or admin)', security, params: idParams },
      },
      async (request) => cancelEvent(ctx, actorOf(request), request.params.id),
    );
  };
