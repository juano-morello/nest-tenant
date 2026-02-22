import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { TenantNotFoundError } from '../errors/tenant-not-found.error';

/**
 * Parameter decorator that extracts the current tenant ID from the request.
 *
 * The tenant ID is set on `req['__tenantId']` by the TenantContextMiddleware.
 *
 * @example
 * ```typescript
 * @Get()
 * findAll(@CurrentTenant() tenantId: string) {
 *   // tenantId is guaranteed to be a non-null string
 * }
 * ```
 *
 * @throws TenantNotFoundError if no tenant ID is available on the request.
 */
export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    const tenantId = request['__tenantId'];
    if (!tenantId) {
      throw new TenantNotFoundError();
    }
    return tenantId;
  },
);

