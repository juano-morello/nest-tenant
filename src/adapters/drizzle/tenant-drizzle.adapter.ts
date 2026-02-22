import { Injectable, Inject, OnModuleDestroy } from '@nestjs/common';
import { TenantOrmAdapter } from '../adapter.interface';
import { TenantContext } from '../../context/tenant-context.service';

/**
 * Injection token for Drizzle adapter options.
 * Defined here (not in the module) to avoid circular imports.
 */
export const TENANT_DRIZZLE_OPTIONS = Symbol('TENANT_DRIZZLE_OPTIONS');

/**
 * Minimal Drizzle database interface for tenant-scoped operations.
 *
 * Represents the object returned by `drizzle(client)`. We define a minimal
 * interface rather than importing from `drizzle-orm` to avoid a hard
 * dependency — `drizzle-orm` is an optional peer dep.
 */
export interface TenantDrizzleClient {
  /** Execute a raw SQL query via Drizzle's `execute()`. */
  execute: (query: unknown) => Promise<unknown>;
  /** Allow any Drizzle query builder access (e.g., db.select(), db.insert()). */
  [key: string]: unknown;
}

/**
 * Type for the `drizzle()` factory function from `drizzle-orm/node-postgres`.
 * Defined here to avoid importing `drizzle-orm` directly.
 */
export type DrizzleFactory = (client: unknown, config?: unknown) => TenantDrizzleClient;

/** Options passed to the adapter at construction time. */
export interface TenantDrizzleAdapterOptions {
  /** Optional Drizzle schema for typed queries. */
  schema?: Record<string, unknown>;
  /** The `drizzle` factory function, injected by the module. */
  drizzleFn: DrizzleFactory;
}

/**
 * Drizzle adapter for `@juanomorello/nest-tenant`.
 *
 * Implements `TenantOrmAdapter<TenantDrizzleClient>` using `TenantContext`
 * for connection management. Each `withClient()` call:
 * 1. Acquires a tenant-scoped connection (SET LOCAL already applied)
 * 2. Creates a Drizzle instance wrapping the raw `PoolClient`
 * 3. Passes the Drizzle `db` instance to the callback
 * 4. Connection auto-releases when `withConnection` callback completes
 *
 * @example
 * ```typescript
 * @Injectable()
 * export class UserService {
 *   constructor(private readonly adapter: TenantDrizzleAdapter) {}
 *
 *   async findAll() {
 *     return this.adapter.withClient(async (db) => {
 *       return db.select().from(users);
 *     });
 *   }
 * }
 * ```
 */
@Injectable()
export class TenantDrizzleAdapter
  implements TenantOrmAdapter<TenantDrizzleClient>, OnModuleDestroy
{
  private readonly schema?: Record<string, unknown>;
  private readonly drizzleFn: DrizzleFactory;

  constructor(
    private readonly tenantContext: TenantContext,
    @Inject(TENANT_DRIZZLE_OPTIONS)
    options: TenantDrizzleAdapterOptions,
  ) {
    this.schema = options.schema;
    this.drizzleFn = options.drizzleFn;
  }

  /**
   * Execute a callback with a tenant-scoped Drizzle database instance.
   * The connection lifecycle is managed automatically by TenantContext.
   */
  async withClient<T>(
    callback: (client: TenantDrizzleClient) => Promise<T>,
  ): Promise<T> {
    return this.tenantContext.withConnection(async (connection) => {
      const config = this.schema ? { schema: this.schema } : undefined;
      const db = this.drizzleFn(connection.client, config);
      return callback(db);
    });
  }

  /**
   * Called during module shutdown. No additional cleanup needed
   * since TenantContext manages the connection pool lifecycle.
   */
  async onDestroy(): Promise<void> {
    // No-op: TenantContext owns the connection pool lifecycle.
  }

  /** NestJS lifecycle hook — delegates to onDestroy(). */
  async onModuleDestroy(): Promise<void> {
    return this.onDestroy();
  }
}

