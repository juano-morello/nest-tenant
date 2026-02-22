import { PoolClient } from 'pg';

/**
 * Abstraction for tenant data isolation strategies.
 *
 * Implementations apply tenant-scoped isolation to a database connection
 * before any queries are executed within a transaction.
 */
export interface TenantIsolationStrategy {
  /**
   * Apply tenant isolation to a database connection.
   *
   * Called after `BEGIN` and before any application queries.
   *
   * - **RLS**: `SELECT set_config('app.current_tenant', tenantId, true)`
   * - **Schema**: `SET search_path = 'tenant_<id>', public`
   */
  applyIsolation(client: PoolClient, tenantId: string): Promise<void>;

  /** Strategy name for logging and events. */
  readonly name: string;
}

