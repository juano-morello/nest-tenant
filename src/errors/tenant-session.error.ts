import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Thrown when SET LOCAL (set_config) fails on a database connection.
 * This usually indicates:
 * - The session variable is not registered in postgresql.conf / ALTER DATABASE SET
 * - The connection was lost
 * - The database role lacks permission to set the variable
 * HTTP 500.
 */
export class TenantSessionError extends HttpException {
  constructor(
    public readonly sessionVariable: string,
    public readonly cause: Error,
    message?: string,
  ) {
    super(
      message ?? `Failed to set PostgreSQL session variable '${sessionVariable}'. ` +
        `Ensure the variable is registered via ALTER DATABASE ... SET ${sessionVariable} = ''. ` +
        `Original error: ${cause.message}`,
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }
}

