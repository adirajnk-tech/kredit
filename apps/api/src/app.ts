import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyServerOptions } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { AppContext } from './application/context.js';
import { catalogRoutes } from './modules/catalog/http/routes.js';
import { eventRoutes } from './modules/events/http/routes.js';
import { identityRoutes } from './modules/identity/http/routes.js';
import { jobRoutes } from './modules/jobs/http/routes.js';
import { karmaRoutes, publicRoutes } from './modules/karma/http/routes.js';
import { paymentRoutes } from './modules/payments/http/routes.js';
import { placeRoutes } from './modules/places/http/routes.js';
import { progressRoutes } from './modules/progress/http/routes.js';
import { ratingRoutes } from './modules/ratings/http/routes.js';
import { reportRoutes } from './modules/reports/http/routes.js';
import { rideRoutes } from './modules/rides/http/routes.js';
import { skillRoutes } from './modules/skills/http/routes.js';
import { staffRoutes } from './modules/staff/http/routes.js';
import { supportRoutes } from './modules/support/http/routes.js';
import { healthRoutes, internalRoutes } from './modules/system/http/routes.js';
import { disputeRoutes } from './modules/trust-safety/http/routes.js';
import { uploadRoutes } from './modules/uploads/http/routes.js';
import { userRoutes } from './modules/users/http/routes.js';
import { verificationRoutes } from './modules/verification/http/routes.js';
import { authPlugin } from './shared/http/auth.js';
import { registerErrorHandler } from './shared/http/error-handler.js';

export const API_VERSION = '0.6.0';

export interface AppOptions {
  ctx: AppContext;
  ping: () => Promise<void>;
  corsOrigins: string[];
  rateLimitPerMinute: number;
  /** Stricter limit for sign-in and refresh, per client IP. */
  authRateLimitPerMinute: number;
  cronSecret?: string;
  logger?: FastifyServerOptions['logger'];
  exposeDocs?: boolean;
}

/** Builds the HTTP application. No I/O happens here, so tests can build it against any database. */
export async function buildApp(options: AppOptions) {
  const app = Fastify({
    logger: options.logger ?? false,
    trustProxy: true,
    genReqId: (req) => (req.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID(),
    ajv: { customOptions: { coerceTypes: false } },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandler(app);

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, { origin: options.corsOrigins, credentials: false });
  await app.register(rateLimit, { max: options.rateLimitPerMinute, timeWindow: '1 minute' });

  if (options.exposeDocs !== false) {
    await app.register(swagger, {
      openapi: {
        info: {
          title: 'KREDIT API',
          version: API_VERSION,
          description:
            'Trust and reputation platform for India’s informal workforce. See docs/ in the repository.',
        },
        servers: [{ url: '/' }],
        components: {
          securitySchemes: {
            bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            staffAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
              description: 'Admin portal session token from /admin/v1/auth/login',
            },
          },
        },
      },
      transform: jsonSchemaTransform,
    });
    await app.register(swaggerUi, { routePrefix: '/docs' });
  }

  await app.register(authPlugin, { tokens: options.ctx.tokens });
  await app.register(healthRoutes({ ping: options.ping, version: API_VERSION }));

  const { ctx } = options;
  await app.register(
    async (v1) => {
      await v1.register(identityRoutes(ctx, options.authRateLimitPerMinute));
      await v1.register(catalogRoutes(ctx));
      await v1.register(userRoutes(ctx));
      await v1.register(karmaRoutes(ctx));
      await v1.register(jobRoutes(ctx));
      await v1.register(paymentRoutes(ctx));
      await v1.register(ratingRoutes(ctx));
      await v1.register(disputeRoutes(ctx));
      await v1.register(eventRoutes(ctx));
      await v1.register(uploadRoutes(ctx));
      await v1.register(publicRoutes(ctx));
      await v1.register(supportRoutes(ctx));
      await v1.register(verificationRoutes(ctx));
      await v1.register(rideRoutes(ctx));
      await v1.register(skillRoutes(ctx));
      await v1.register(placeRoutes(ctx));
      await v1.register(progressRoutes(ctx));
      await v1.register(reportRoutes(ctx));
    },
    { prefix: '/v1' },
  );
  await app.register(staffRoutes(ctx, options.authRateLimitPerMinute), { prefix: '/admin/v1' });
  await app.register(internalRoutes(ctx, options.cronSecret), { prefix: '/internal' });

  return app;
}
