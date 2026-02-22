import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Thrown when a request reaches a protected route without a tenant context.
 * HTTP 403 — the request is understood but the server refuses to process it
 * without tenant identification.
 */
export class TenantNotFoundError extends HttpException {
  constructor(message?: string) {
    super(
      message ?? 'Tenant context is required but was not found. ' +
        'Provide a tenant identifier via the configured resolver, ' +
        'or mark this route with @PublicRoute().',
      HttpStatus.FORBIDDEN,
    );
  }
}

