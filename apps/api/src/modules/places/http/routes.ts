import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { geoPointSchema, idParams } from '../../../shared/http/schemas.js';
import { addPlace, getPlace, reviewPlace, searchPlaces } from '../application/places.js';

const kind = z.enum(['hotel', 'homestay', 'villa', 'restaurant', 'shop', 'other']);

/** Hotels and businesses rated by guests and by the people who work there. */
export const placeRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];
    const tags = ['places'];

    app.get(
      '/places',
      {
        schema: {
          tags,
          summary: 'Hotels, homestays and businesses near a place, with ratings',
          security,
          querystring: z.object({
            lat: z.coerce.number().min(6).max(38),
            lng: z.coerce.number().min(68).max(98),
            q: z.string().trim().max(60).optional(),
            kind: kind.optional(),
          }),
        },
      },
      async (request) => ({
        items: await searchPlaces(ctx, {
          near: { lat: request.query.lat, lng: request.query.lng },
          q: request.query.q,
          kind: request.query.kind,
        }),
      }),
    );
    app.post(
      '/places',
      {
        schema: {
          tags,
          summary: 'Add a place (returns the existing one if it is already listed)',
          security,
          body: z.object({
            name: z.string().trim().min(2).max(120),
            kind,
            area: z.string().trim().max(120).nullable().optional(),
            location: geoPointSchema,
          }),
        },
      },
      async (request, reply) => {
        const result = await addPlace(ctx, actorOf(request), request.body);
        return reply.status(result.existed ? 200 : 201).send(result);
      },
    );
    app.get(
      '/places/:id',
      {
        schema: {
          tags,
          summary: 'A place with its ratings and reviews',
          security,
          params: idParams,
        },
      },
      async (request) => getPlace(ctx, actorOf(request), request.params.id),
    );
    app.post(
      '/places/:id/reviews',
      {
        schema: {
          tags,
          summary: 'Rate a place as a guest, or as a worker (employer rating)',
          security,
          params: idParams,
          body: z.object({
            perspective: z.enum(['guest', 'worker']),
            stars: z.number().int().min(1).max(5),
            tags: z.array(z.string().max(30)).max(8).optional(),
            comment: z.string().trim().max(1000).nullable().optional(),
            location: geoPointSchema.nullable().optional(),
          }),
        },
      },
      async (request) => reviewPlace(ctx, actorOf(request), request.params.id, request.body),
    );
  };
