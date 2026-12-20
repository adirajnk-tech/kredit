import type { FastifyError, FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError, type ErrorCode } from '../domain/errors.js';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  BUSINESS_RULE_VIOLATION: 422,
  RATE_LIMITED: 429,
};

/**
 * Renders every error as an RFC 9457 problem document:
 * { type, title, status, code, detail, details?, requestId }
 */
export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    const problem = (status: number, code: string, detail: string, details?: unknown) =>
      reply
        .status(status)
        .type('application/problem+json')
        .send({
          type: `https://kredit.app/problems/${code.toLowerCase().replaceAll('_', '-')}`,
          title: code,
          status,
          code,
          detail,
          ...(details ? { details } : {}),
          requestId: request.id,
        });

    if (error instanceof AppError) {
      return problem(STATUS_BY_CODE[error.code], error.code, error.message, error.details);
    }
    if (hasZodFastifySchemaValidationErrors(error)) {
      return problem(400, 'VALIDATION_FAILED', 'The request is not valid', {
        issues: error.validation.map((v) => ({
          path: v.instancePath,
          message: v.message,
        })),
      });
    }
    if (error.statusCode === 429) {
      return problem(429, 'RATE_LIMITED', 'Too many requests, slow down');
    }
    if (error.statusCode && error.statusCode < 500) {
      return problem(error.statusCode, 'BAD_REQUEST', error.message);
    }
    request.log.error({ err: error }, 'Unhandled error');
    return problem(500, 'INTERNAL_ERROR', 'Something went wrong on our side');
  });

  app.setNotFoundHandler((request, reply) =>
    reply
      .status(404)
      .type('application/problem+json')
      .send({
        type: 'https://kredit.app/problems/not-found',
        title: 'NOT_FOUND',
        status: 404,
        code: 'NOT_FOUND',
        detail: `Route ${request.method} ${request.url} does not exist`,
        requestId: request.id,
      }),
  );
}
