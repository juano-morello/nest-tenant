import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { TenantOrmAdapter } from '../adapter.interface';
import { TenantContext } from '../../context/tenant-context.service';

/**
 * Lightweight TypeORM-compatible query interface backed by a tenant-scoped connection.
 *
 * TypeORM's `QueryRunner` is tightly coupled to `DataSource` internals, making it
 * impractical to inject an existing `PoolClient`. Instead, this adapter provides
 * a `TenantQueryRunner` — a minimal interface that supports `query()` and
 * `manager`-style operations through the tenant-scoped connection.
 *
 * The key value: SET LOCAL is applied automatically by `TenantAwarePool`,
 * so all queries through this runner are RLS-scoped.
 */
export interface TenantQueryRunner {
  /**
   * Execute a raw SQL query with optional parameters.
   * The connection already has SET LOCAL applied — RLS is active.
   */
  query(query: string, parameters?: unknown[]): Promise<unknown>;
}

/**
 * TypeORM adapter for `@juanomorello/nest-tenant`.
 *
 * Implements `TenantOrmAdapter<TenantQueryRunner>` using `TenantAwarePool`
 * for connection management. Each `withClient()` call:
 * 1. Acquires a tenant-scoped connection (SET LOCAL already applied)
 * 2. Wraps it in a `TenantQueryRunner`
 * 3. Passes the runner to the callback
 * 4. Releases the connection when done (even on error)
 *
 * @example
 * ```typescript
 * @Injectable()
 * export class UserService {
 *   constructor(private readonly adapter: TenantTypeOrmAdapter) {}
 *
 *   async findAll(): Promise<User[]> {
 *     return this.adapter.withClient(async (runner) => {
 *       const result = await runner.query('SELECT * FROM users');
 *       return result as User[];
 *     });
 *   }
 * }
 * ```
 */
@Injectable()
export class TenantTypeOrmAdapter
  implements TenantOrmAdapter<TenantQueryRunner>, OnModuleDestroy
{
  constructor(private readonly tenantContext: TenantContext) {}

  /**
   * Execute a callback with a tenant-scoped query runner.
   * The connection lifecycle (BEGIN/COMMIT/ROLLBACK) is managed automatically.
   */
  async withClient<T>(
    callback: (client: TenantQueryRunner) => Promise<T>,
  ): Promise<T> {
    return this.tenantContext.withConnection(async (connection) => {
      const runner: TenantQueryRunner = {
        query: (sql: string, parameters?: unknown[]) =>
          connection.query(sql, parameters),
      };
      return callback(runner);
    });
  }

  /**
   * Called during module shutdown. No additional cleanup needed
   * since TenantAwarePool manages the connection pool lifecycle.
   */
  async onDestroy(): Promise<void> {
    // No-op: TenantAwarePool owns the connection pool lifecycle.
  }

  /** NestJS lifecycle hook — delegates to onDestroy(). */
  async onModuleDestroy(): Promise<void> {
    return this.onDestroy();
  }
}

