import { PoolClient, QueryResult, QueryResultRow } from 'pg';

/**
 * A database connection that has already executed `SET LOCAL` for the
 * current tenant. All queries through this connection are automatically
 * scoped by PostgreSQL RLS policies.
 *
 * Always call `release()` when done — this commits the transaction
 * and returns the connection to the pool.
 */
export interface TenantScopedConnection {
  /**
   * Execute a parameterized SQL query.
   * The tenant session variable is already set — RLS policies are active.
   *
   * @param text  - SQL query text with $1, $2, ... placeholders.
   * @param values - Parameter values (never interpolated into SQL).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query<T extends QueryResultRow = any>(
    text: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    values?: any[],
  ): Promise<QueryResult<T>>;

  /**
   * Commit the transaction and release the connection back to the pool.
   * After calling `release()`, the `SET LOCAL` value is automatically
   * cleared (transaction ended) — the connection is safe for reuse.
   *
   * Calling `release()` more than once is a no-op.
   */
  release(): Promise<void>;

  /**
   * Rollback the transaction and release the connection back to the pool.
   * Use this when an error occurs and you want to discard all changes
   * made during the transaction.
   *
   * Calling `rollback()` more than once is a no-op.
   * Calling `rollback()` after `release()` is also a no-op.
   */
  rollback(): Promise<void>;

  /** The underlying `pg.PoolClient`. For advanced use only. */
  readonly client: PoolClient;

  /** The tenant ID this connection is scoped to. */
  readonly tenantId: string;
}

