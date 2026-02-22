/**
 * Base interface for ORM-specific tenant adapters.
 *
 * Each adapter (TypeORM, Prisma, Drizzle) implements this interface
 * to provide a tenant-scoped ORM client with RLS context already set.
 *
 * @typeParam TClient - The ORM-specific client type (e.g., EntityManager, PrismaClient, DrizzleClient)
 */
export interface TenantOrmAdapter<TClient> {
  /**
   * Get a tenant-scoped ORM client. The returned client has already
   * executed SET LOCAL for the current tenant's RLS context.
   */
  withClient<T>(callback: (client: TClient) => Promise<T>): Promise<T>;

  /**
   * Called during module shutdown to clean up adapter resources.
   */
  onDestroy?(): Promise<void>;
}

