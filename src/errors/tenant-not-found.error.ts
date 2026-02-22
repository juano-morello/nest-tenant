import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Thrown when a request reaches a protected route without a tenant context.
 * HTTP 403 — the request is understood but the server refuses to process it
 * without tenant identification.
 */
export class TenantNotFoundError extends HttpException {
  /**
   * @param message  Custom error message. Defaults to a descriptive tenant-not-found message.
   * @param statusCode  HTTP status code. Must be 400–599. Default: `HttpStatus.FORBIDDEN` (403).
   */
  constructor(message?: string, statusCode?: number) {
    if (statusCode !== undefined && (statusCode < 400 || statusCode > 599 || !Number.isInteger(statusCode))) {
      throw new Error(
        `Invalid HTTP status code ${statusCode} for TenantNotFoundError. Must be an integer between 400 and 599.`,
      );
    }
    super(
      message ?? 'Tenant context is required but was not found. ' +
        'Provide a tenant identifier via the configured resolver, ' +
        'or mark this route with @PublicRoute().',
      statusCode ?? HttpStatus.FORBIDDEN,
    );
  }
}

