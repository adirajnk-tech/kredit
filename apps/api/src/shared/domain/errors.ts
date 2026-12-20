/**
 * Domain and application errors. The HTTP layer maps each `code` to a status
 * and renders an RFC 9457 problem document, so use cases never know about HTTP.
 */
export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BUSINESS_RULE_VIOLATION'
  | 'RATE_LIMITED';

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION_FAILED', message, details);
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = 'Authentication required') {
    super('UNAUTHENTICATED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You are not allowed to do this') {
    super('FORBIDDEN', message);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super('NOT_FOUND', id ? `${resource} ${id} was not found` : `${resource} was not found`, {
      resource,
    });
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('CONFLICT', message, details);
  }
}

/** A request that is well formed but breaks a rule of the domain (wrong state, limits, timing). */
export class BusinessRuleError extends AppError {
  constructor(
    readonly rule: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super('BUSINESS_RULE_VIOLATION', message, { rule, ...details });
  }
}

export class RateLimitedError extends AppError {
  constructor(message = 'Too many attempts, try again later') {
    super('RATE_LIMITED', message);
  }
}
