import type { FastifyInstance, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { Actor } from '../../application/context.js';
import type { AccessTokenService } from '../../modules/identity/application/ports.js';
import { ForbiddenError, UnauthenticatedError } from '../domain/errors.js';
import type { Role } from '../domain/types.js';

declare module 'fastify' {
  interface FastifyRequest {
    actor: Actor | null;
  }
  interface FastifyInstance {
    authenticate: (request: FastifyRequest) => Promise<void>;
    requireRole: (role: Role) => (request: FastifyRequest) => Promise<void>;
  }
}

/** Reads `Authorization: Bearer <access token>` and exposes `request.actor`. */
export const authPlugin = fp<{ tokens: AccessTokenService }>(async (app, { tokens }) => {
  app.decorateRequest('actor', null);

  app.decorate('authenticate', async (request: FastifyRequest) => {
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthenticatedError();
    request.actor = await tokens.verify(header.slice(7).trim());
  });

  app.decorate('requireRole', (role: Role) => async (request: FastifyRequest) => {
    await app.authenticate(request);
    if (!request.actor?.roles.includes(role)) throw new ForbiddenError(`Requires the ${role} role`);
  });
});

/** The authenticated actor. Only call in routes guarded by `authenticate` or `requireRole`. */
export function actorOf(request: FastifyRequest): Actor {
  if (!request.actor) throw new UnauthenticatedError();
  return request.actor;
}

export type App = FastifyInstance;
