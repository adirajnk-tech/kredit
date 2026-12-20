import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { geoPointSchema, idParams } from '../../../shared/http/schemas.js';
import {
  cancelRide,
  cancelSeat,
  confirmArrival,
  getRide,
  listMyRides,
  offerRide,
  requestSeat,
  respondToSeat,
  searchRides,
} from '../application/rides.js';

const place = geoPointSchema.extend({ label: z.string().trim().min(2).max(120) });
const lat = z.coerce.number().min(6).max(38);
const lng = z.coerce.number().min(68).max(98);
const bookingParams = z.object({ id: z.uuid(), bookingId: z.uuid() });

/** Same-route travel sharing (fuel cost-share only). */
export const rideRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];
    const tags = ['rides'];

    app.post(
      '/rides',
      {
        schema: {
          tags,
          summary: 'Offer seats on a trip I am already making',
          security,
          body: z.object({
            vehicle: z.enum(['car', 'bike', 'scooter']),
            from: place,
            to: place,
            departAt: z.coerce.date(),
            seats: z.number().int().min(1).max(4),
            mileageKmpl: z.number().min(5).max(100).optional(),
            fuelPricePaise: z.number().int().min(5_000).max(20_000).optional(),
            note: z.string().trim().max(300).nullable().optional(),
            /** The driver confirms they make this trip anyway and ask only for the fuel share. */
            costShareOnly: z.literal(true),
          }),
        },
      },
      async (request, reply) =>
        reply.status(201).send(await offerRide(ctx, actorOf(request), request.body)),
    );
    app.get(
      '/rides',
      {
        schema: {
          tags,
          summary: 'Find rides going my way',
          security,
          querystring: z.object({
            fromLat: lat,
            fromLng: lng,
            toLat: lat,
            toLng: lng,
            date: z.coerce.date().optional(),
          }),
        },
      },
      async (request) => {
        const q = request.query;
        return {
          items: await searchRides(ctx, actorOf(request), {
            from: { lat: q.fromLat, lng: q.fromLng },
            to: { lat: q.toLat, lng: q.toLng },
            date: q.date,
          }),
        };
      },
    );
    app.get(
      '/rides/mine',
      { schema: { tags, summary: 'Rides I drive and rides I joined', security } },
      async (request) => listMyRides(ctx, actorOf(request)),
    );
    app.get(
      '/rides/:id',
      { schema: { tags, summary: 'One ride', security, params: idParams } },
      async (request) => getRide(ctx, actorOf(request), request.params.id),
    );
    app.post(
      '/rides/:id/book',
      {
        schema: {
          tags,
          summary: 'Ask for a seat, settling by UPI fuel share or as a free Karma ride',
          security,
          params: idParams,
          body: z.object({ settle: z.enum(['upi', 'karma']) }),
        },
      },
      async (request, reply) =>
        reply
          .status(201)
          .send(await requestSeat(ctx, actorOf(request), request.params.id, request.body.settle)),
    );
    app.post(
      '/rides/:id/bookings/:bookingId/accept',
      {
        schema: { tags, summary: 'Driver accepts a seat request', security, params: bookingParams },
      },
      async (request) =>
        respondToSeat(ctx, actorOf(request), request.params.id, request.params.bookingId, true),
    );
    app.post(
      '/rides/:id/bookings/:bookingId/decline',
      {
        schema: {
          tags,
          summary: 'Driver declines a seat request',
          security,
          params: bookingParams,
        },
      },
      async (request) =>
        respondToSeat(ctx, actorOf(request), request.params.id, request.params.bookingId, false),
    );
    app.post(
      '/rides/:id/bookings/:bookingId/cancel',
      {
        schema: {
          tags,
          summary: 'Cancel a seat (rider or driver)',
          security,
          params: bookingParams,
        },
      },
      async (request) =>
        cancelSeat(ctx, actorOf(request), request.params.id, request.params.bookingId),
    );
    app.post(
      '/rides/:id/cancel',
      { schema: { tags, summary: 'Driver cancels the ride', security, params: idParams } },
      async (request, reply) => {
        await cancelRide(ctx, actorOf(request), request.params.id);
        return reply.status(204).send();
      },
    );
    app.post(
      '/rides/:id/arrived',
      { schema: { tags, summary: 'Rider confirms the trip happened', security, params: idParams } },
      async (request) => confirmArrival(ctx, actorOf(request), request.params.id),
    );
  };
