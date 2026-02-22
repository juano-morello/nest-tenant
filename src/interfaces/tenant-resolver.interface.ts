import { TenantRequest } from './tenant-request.interface';

/**
 * Contract for extracting a tenant identifier from an incoming HTTP request.
 *
 * Implement this interface for class-based custom resolvers that need
 * NestJS dependency injection (e.g., to read from a database or cache).
 *
 * @example
 * ```typescript
 * @Injectable()
 * class DatabaseResolver implements TenantResolver {
 *   constructor(private readonly tenantRepo: TenantRepository) {}
 *
 *   async resolve(request: TenantRequest): Promise<string | null> {
 *     const apiKey = request.headers['x-api-key'] as string;
 *     if (!apiKey) return null;
 *     const tenant = await this.tenantRepo.findByApiKey(apiKey);
 *     return tenant?.id ?? null;
 *   }
 * }
 * ```
 */
export interface TenantResolver {
  /**
   * Extract the tenant identifier from the incoming request.
   *
   * @param request - The incoming HTTP request (framework-agnostic {@link TenantRequest}).
   * @returns The tenant ID string, or `null` if no tenant could be determined.
   *          Returning `null` on a non-`@PublicRoute()` endpoint triggers
   *          the TenantGuard rejection (HTTP 403).
   */
  resolve(request: TenantRequest): string | null | Promise<string | null>;
}

