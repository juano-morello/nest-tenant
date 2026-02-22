import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Thrown when a tenant ID is resolved but is not in an allowed list.
 * Reserved for future allowlist/blocklist functionality.
 * HTTP 403.
 */
export class TenantForbiddenError extends HttpException {
  constructor(tenantId: string, message?: string) {
    super(
      message ?? `Tenant '${tenantId}' is not permitted to access this resource.`,
      HttpStatus.FORBIDDEN,
    );
  }
}

