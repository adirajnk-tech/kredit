import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import {
  deviceLocationSchema,
  geoPointSchema,
  idParams,
  paiseSchema,
} from '../../../shared/http/schemas.js';
import { listMessages, postMessage } from '../application/messages.js';
import {
  cancelTask,
  completeTask,
  getJobCodes,
  getTask,
  listMyOffers,
  listMyTasks,
  postTask,
  reportNoShow,
  respondToOffer,
  sendOffers,
  startTask,
  suggestWorkers,
} from '../application/tasks.js';
import { TASK_STATUSES } from '../domain/task.js';

/**
 * Job-code guesses are limited per task (and caller IP), not per IP alone: many people in India
 * share one carrier IP, so a plain per-IP limit would block honest workers on other jobs.
 */
const perTaskCodeLimit = {
  max: 10,
  timeWindow: '1 minute',
  keyGenerator: (request: { ip: string; params: unknown }) =>
    `${request.ip}:${(request.params as { id?: string }).id ?? ''}`,
};

export const jobRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];
    const tags = ['tasks'];

    app.post(
      '/tasks',
      {
        schema: {
          tags,
          summary: 'Post a task',
          security,
          body: z.object({
            categorySlug: z.string().min(2).max(40),
            title: z.string().trim().min(3).max(120),
            description: z.string().trim().max(2000).nullable().optional(),
            location: geoPointSchema,
            addressText: z.string().trim().max(300).nullable().optional(),
            budgetPaise: paiseSchema,
            scheduledFor: z.coerce.date(),
            photoUrls: z.array(z.url()).max(5).optional(),
          }),
        },
      },
      async (request, reply) =>
        reply.status(201).send(await postTask(ctx, actorOf(request), request.body)),
    );

    app.get(
      '/tasks',
      {
        schema: {
          tags,
          summary: 'My tasks as customer or worker',
          security,
          querystring: z.object({
            as: z.enum(['customer', 'worker']).default('customer'),
            status: z
              .string()
              .optional()
              .transform((s) => (s ? s.split(',') : undefined))
              .pipe(z.array(z.enum(TASK_STATUSES)).optional()),
            limit: z.coerce.number().int().min(1).max(100).default(20),
            before: z.coerce.date().optional(),
          }),
        },
      },
      async (request) => {
        const { as, status, limit, before } = request.query;
        const items = await listMyTasks(ctx, actorOf(request), {
          as,
          statuses: status,
          limit,
          before,
        });
        return {
          items,
          nextCursor: items.length === limit ? items.at(-1)!.createdAt.toISOString() : null,
        };
      },
    );

    app.get(
      '/tasks/:id',
      { schema: { tags, summary: 'Task details', security, params: idParams } },
      async (request) => getTask(ctx, actorOf(request), request.params.id),
    );

    app.get(
      '/tasks/:id/suggested-workers',
      {
        schema: { tags, summary: 'Ranked nearby workers for my task', security, params: idParams },
      },
      async (request) => ({
        items: await suggestWorkers(ctx, actorOf(request), request.params.id),
      }),
    );

    app.post(
      '/tasks/:id/offers',
      {
        schema: {
          tags,
          summary: 'Offer my task to up to 3 workers; the first to accept gets it',
          security,
          params: idParams,
          body: z.object({ workerIds: z.array(z.uuid()).min(1).max(3) }),
        },
      },
      async (request) => ({
        items: await sendOffers(ctx, actorOf(request), request.params.id, request.body.workerIds),
      }),
    );

    app.post(
      '/tasks/:id/cancel',
      {
        schema: {
          tags,
          summary: 'Cancel my task before work starts',
          security,
          params: idParams,
          body: z.object({ reason: z.string().trim().max(300).default('') }),
        },
      },
      async (request) => cancelTask(ctx, actorOf(request), request.params.id, request.body.reason),
    );

    app.get(
      '/tasks/:id/codes',
      {
        schema: {
          tags,
          summary: 'Start and finish codes (customer only)',
          security,
          params: idParams,
        },
      },
      async (request) => getJobCodes(ctx, actorOf(request), request.params.id),
    );

    app.post(
      '/tasks/:id/start',
      {
        config: { rateLimit: perTaskCodeLimit },
        schema: {
          tags,
          summary: 'Worker starts the job with the customer start code',
          security,
          params: idParams,
          body: z.object({
            code: z.string().regex(/^\d{4}$/),
            location: deviceLocationSchema.optional(),
          }),
        },
      },
      async (request) => startTask(ctx, actorOf(request), request.params.id, request.body),
    );

    app.post(
      '/tasks/:id/complete',
      {
        config: { rateLimit: perTaskCodeLimit },
        schema: {
          tags,
          summary: 'Worker finishes the job with the customer finish code',
          security,
          params: idParams,
          body: z.object({
            code: z.string().regex(/^\d{4}$/),
            location: deviceLocationSchema.optional(),
          }),
        },
      },
      async (request) => completeTask(ctx, actorOf(request), request.params.id, request.body),
    );

    app.post(
      '/tasks/:id/no-show',
      {
        schema: {
          tags,
          summary: 'Report that the assigned worker did not come',
          security,
          params: idParams,
        },
      },
      async (request) => reportNoShow(ctx, actorOf(request), request.params.id),
    );

    app.get(
      '/tasks/:id/messages',
      {
        schema: {
          tags,
          summary: 'Task chat messages',
          security,
          params: idParams,
          querystring: z.object({
            after: z.coerce.date().optional(),
            limit: z.coerce.number().int().min(1).max(200).default(50),
          }),
        },
      },
      async (request) => ({
        items: await listMessages(ctx, actorOf(request), request.params.id, request.query),
      }),
    );

    app.post(
      '/tasks/:id/messages',
      {
        config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
        schema: {
          tags,
          summary: 'Send a task chat message',
          security,
          params: idParams,
          body: z.object({ body: z.string().trim().min(1).max(2000) }),
        },
      },
      async (request, reply) =>
        reply
          .status(201)
          .send(await postMessage(ctx, actorOf(request), request.params.id, request.body.body)),
    );

    app.get(
      '/offers',
      { schema: { tags: ['offers'], summary: 'My open job offers (worker)', security } },
      async (request) => ({ items: await listMyOffers(ctx, actorOf(request)) }),
    );

    app.post(
      '/offers/:id/accept',
      { schema: { tags: ['offers'], summary: 'Accept an offer', security, params: idParams } },
      async (request) => respondToOffer(ctx, actorOf(request), request.params.id, 'accept'),
    );

    app.post(
      '/offers/:id/decline',
      { schema: { tags: ['offers'], summary: 'Decline an offer', security, params: idParams } },
      async (request) => respondToOffer(ctx, actorOf(request), request.params.id, 'decline'),
    );
  };
