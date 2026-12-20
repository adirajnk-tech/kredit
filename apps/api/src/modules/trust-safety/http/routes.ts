import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { ROLES } from '../../../shared/domain/types.js';
import { actorOf } from '../../../shared/http/auth.js';
import { presentMe } from '../../../shared/http/presenters.js';
import { idParams } from '../../../shared/http/schemas.js';
import {
  adjustKarma,
  getUserRisk,
  grantRole,
  listDisputes,
  listFlags,
  reviewFlag,
  setKarmaFrozen,
  setUserStatus,
} from '../application/admin.js';
import { raiseDispute, resolveDispute } from '../application/disputes.js';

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

/** Admin panel API. Every mutation is written to the audit log. */
export const adminRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.requireRole('admin'));
    const security = [{ bearerAuth: [] }];
    const tags = ['admin'];
    const reason = z.string().trim().min(3).max(500);

    app.get(
      '/flags',
      {
        schema: {
          tags,
          summary: 'Anti-gaming flags',
          security,
          querystring: z.object({
            status: z.enum(['open', 'dismissed', 'actioned']).default('open'),
            limit: z.coerce.number().int().min(1).max(200).default(50),
          }),
        },
      },
      async (request) => ({
        items: await listFlags(ctx, request.query.status, request.query.limit),
      }),
    );

    app.post(
      '/flags/:id/review',
      {
        schema: {
          tags,
          summary: 'Dismiss or action a flag',
          security,
          params: idParams,
          body: z.object({ status: z.enum(['dismissed', 'actioned']) }),
        },
      },
      async (request) => reviewFlag(ctx, actorOf(request), request.params.id, request.body.status),
    );

    app.get(
      '/disputes',
      {
        schema: {
          tags,
          summary: 'Disputes queue',
          security,
          querystring: z.object({
            status: z.enum(['open', 'resolved']).default('open'),
            limit: z.coerce.number().int().min(1).max(200).default(50),
          }),
        },
      },
      async (request) => ({
        items: await listDisputes(ctx, request.query.status, request.query.limit),
      }),
    );

    app.post(
      '/disputes/:id/resolve',
      {
        schema: {
          tags,
          summary: 'Resolve a dispute',
          security,
          params: idParams,
          body: z.object({
            outcome: z.enum(['worker_at_fault', 'customer_at_fault', 'no_fault']),
            note: reason,
            taskStatus: z.enum(['paid', 'closed', 'cancelled']),
          }),
        },
      },
      async (request) => resolveDispute(ctx, actorOf(request), request.params.id, request.body),
    );

    app.get(
      '/users/:id/risk',
      {
        schema: {
          tags,
          summary: 'Risk score, tier and flag history for a user',
          security,
          params: idParams,
        },
      },
      async (request) => getUserRisk(ctx, request.params.id),
    );

    app.post(
      '/users/:id/karma-freeze',
      {
        schema: {
          tags,
          summary: 'Freeze or unfreeze a user’s Karma (hides them from matching)',
          security,
          params: idParams,
          body: z.object({ frozen: z.boolean(), reason }),
        },
      },
      async (request) =>
        presentMe(await setKarmaFrozen(ctx, actorOf(request), request.params.id, request.body)),
    );

    app.post(
      '/users/:id/status',
      {
        schema: {
          tags,
          summary: 'Suspend or reactivate a user',
          security,
          params: idParams,
          body: z.object({ status: z.enum(['active', 'suspended']), reason }),
        },
      },
      async (request) =>
        presentMe(await setUserStatus(ctx, actorOf(request), request.params.id, request.body)),
    );

    app.post(
      '/users/:id/roles',
      {
        schema: {
          tags,
          summary: 'Grant a role (for example leader or admin)',
          security,
          params: idParams,
          body: z.object({ role: z.enum(ROLES) }),
        },
      },
      async (request) =>
        presentMe(await grantRole(ctx, actorOf(request), request.params.id, request.body.role)),
    );

    app.post(
      '/users/:id/karma-adjustments',
      {
        schema: {
          tags,
          summary: 'Manual Karma correction, recorded in the ledger',
          security,
          params: idParams,
          body: z.object({ points: z.number().min(-200).max(200), reason }),
        },
      },
      async (request, reply) => {
        await adjustKarma(ctx, actorOf(request), request.params.id, request.body);
        return reply.status(204).send();
      },
    );
  };
