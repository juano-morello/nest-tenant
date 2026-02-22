import { SetMetadata } from '@nestjs/common';
import { PUBLIC_ROUTE_KEY } from '../constants';

/**
 * Marks a route or controller as public — the TenantGuard will skip
 * tenant validation for decorated endpoints.
 *
 * Can be applied at the method level or the class (controller) level.
 *
 * @example
 * ```typescript
 * @PublicRoute()
 * @Get('health')
 * health() {
 *   return { status: 'ok' };
 * }
 * ```
 */
export const PublicRoute = () => SetMetadata(PUBLIC_ROUTE_KEY, true);

