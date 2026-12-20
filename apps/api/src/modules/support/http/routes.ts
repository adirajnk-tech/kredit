import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { idParams } from '../../../shared/http/schemas.js';
import { TICKET_KINDS } from '../application/ports.js';
import { getMyTicket, listMyTickets, openTicket, replyToMyTicket } from '../application/support.js';

/** In-app help, grievances and data requests (DPDP: access, correction, erasure, withdrawal). */
export const supportRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    const security = [{ bearerAuth: [] }];
    const tags = ['support'];
    app.post(
      '/support/tickets',
      {
        onRequest: app.authenticate,
        schema: {
          tags,
          summary: 'Ask for help, raise a grievance, or make a data request',
          security,
          body: z.object({
            kind: z.enum(TICKET_KINDS),
            subject: z.string().trim().min(3).max(120),
            body: z.string().trim().min(5).max(4000),
          }),
        },
      },
      async (request, reply) =>
        reply.status(201).send(await openTicket(ctx, actorOf(request), request.body)),
    );
    app.get(
      '/support/tickets',
      { onRequest: app.authenticate, schema: { tags, summary: 'My requests', security } },
      async (request) => ({ items: await listMyTickets(ctx, actorOf(request)) }),
    );
    app.get(
      '/support/tickets/:id',
      {
        onRequest: app.authenticate,
        schema: { tags, summary: 'One of my requests with replies', security, params: idParams },
      },
      async (request) => getMyTicket(ctx, actorOf(request), request.params.id),
    );
    app.post(
      '/support/tickets/:id/messages',
      {
        onRequest: app.authenticate,
        schema: {
          tags,
          summary: 'Reply on my request',
          security,
          params: idParams,
          body: z.object({ body: z.string().trim().min(1).max(4000) }),
        },
      },
      async (request) =>
        replyToMyTicket(ctx, actorOf(request), request.params.id, request.body.body),
    );
  };
