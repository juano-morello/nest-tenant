import { SetMetadata } from '@nestjs/common';
import { BYPASS_RLS_KEY } from '../constants';

/**
 * Marks a controller method to bypass Row-Level Security.
 *
 * When applied, the BypassRLSInterceptor sets the bypass flag in the
 * TenantStore, allowing `BypassService.getConnection()` to return a
 * raw connection without `SET LOCAL`.
 *
 * The bypass flag is automatically reset after the handler completes
 * (even on error) via the rxjs `finalize()` operator.
 *
 * @example
 * ```typescript
 * @BypassRLS()
 * @Get('admin/all')
 * async adminAll() {
 *   const client = await this.tenantContext.getBypassConnection();
 *   // ...
 * }
 * ```
 */
export const BypassRLS = () => SetMetadata(BYPASS_RLS_KEY, true);

