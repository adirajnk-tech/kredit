import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AppContext } from '../../../application/context.js';
import { actorOf } from '../../../shared/http/auth.js';
import { idParams, paiseSchema } from '../../../shared/http/schemas.js';
import { confirmPayment, getPaymentInstructions, reportPayment } from '../application/payments.js';

export const paymentRoutes =
  (ctx: AppContext): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];
    const tags = ['payments'];

    app.get(
      '/tasks/:id/payment-instructions',
      {
        schema: {
          tags,
          summary: "Worker's UPI ID and a upi:// pay link (customer)",
          security,
          params: idParams,
        },
      },
      async (request) => getPaymentInstructions(ctx, actorOf(request), request.params.id),
    );

    app.post(
      '/tasks/:id/payment',
      {
        schema: {
          tags,
          summary: 'Record a UPI payment with its 12-digit reference (customer)',
          security,
          params: idParams,
          body: z.object({
            amountPaise: paiseSchema,
            upiReference: z.string().min(12).max(20),
            payerVpa: z.string().max(256).nullable().optional(),
          }),
        },
      },
      async (request, reply) =>
        reply
          .status(201)
          .send(await reportPayment(ctx, actorOf(request), request.params.id, request.body)),
    );

    app.post(
      '/tasks/:id/payment/confirm',
      {
        schema: {
          tags,
          summary: 'Confirm the money arrived, or report it did not (worker)',
          security,
          params: idParams,
          body: z.object({ received: z.boolean(), note: z.string().max(500).optional() }),
        },
      },
      async (request) => confirmPayment(ctx, actorOf(request), request.params.id, request.body),
    );
  };
