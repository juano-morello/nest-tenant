import { Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { TenantScopedConnection } from '../interfaces/tenant-scoped-connection.interface';
import { TenantStore } from './tenant-store';
import { TenantAwarePool } from '../session/tenant-aware-pool';
import { BypassService } from '../session/bypass.service';

/**
 * Public injectable facade — the single entry-point consumers use
 * for all tenant-related operations.
 *
 * Delegates to internal services:
 * - TenantStore      → getId(), getIdOrNull(), hasTenant()
 * - TenantAwarePool  → getConnection(), withConnection()
 * - BypassService    → getBypassConnection()
 */
@Injectable()
export class TenantContext {
  constructor(
    private readonly store: TenantStore,
    private readonly pool: TenantAwarePool,
    private readonly bypass: BypassService,
  ) {}

  /**
   * Get the current tenant ID.
   * @throws TenantNotFoundError if no context or tenantId is null.
   */
  getId(): string {
    return this.store.getId();
  }

  /**
   * Get the current tenant ID, or null if not available.
   * Does NOT throw — safe for optional tenant checks.
   */
  getIdOrNull(): string | null {
    return this.store.getIdOrNull();
  }

  /**
   * Check whether a tenant context is active and has a non-null tenant ID.
   */
  hasTenant(): boolean {
    return this.store.hasTenant();
  }

  /**
   * Acquire a tenant-scoped database connection with RLS active.
   * The connection has already executed BEGIN and SET LOCAL.
   * Caller is responsible for calling release() when done.
   */
  async getConnection(): Promise<TenantScopedConnection> {
    return this.pool.getConnection();
  }

  /**
   * Get a raw PoolClient without SET LOCAL (bypasses RLS).
   * Requires @BypassRLS() decorator on the controller method.
   *
   * @deprecated Use `withBypassConnection()` instead — it automatically releases
   * the connection back to the pool, preventing connection leaks.
   */
  async getBypassConnection(): Promise<PoolClient> {
    return this.bypass.getConnection();
  }

  /**
   * Execute a callback with a bypass connection that is automatically released.
   * Guarantees the connection is returned to the pool even if the callback throws.
   * Requires @BypassRLS() decorator on the controller method.
   *
   * Prefer this over `getBypassConnection()` to avoid connection leaks.
   */
  async withBypassConnection<T>(
    callback: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    return this.bypass.withBypassConnection(callback);
  }

  /**
   * Execute a callback with a tenant-scoped connection.
   * Handles BEGIN/COMMIT/ROLLBACK lifecycle automatically.
   */
  async withConnection<T>(
    callback: (connection: TenantScopedConnection) => Promise<T>,
  ): Promise<T> {
    return this.pool.withConnection(callback);
  }

  /**
   * Execute a callback within a transaction.
   *
   * - If called OUTSIDE withConnection(): behaves identically to withConnection()
   *   (acquires a new connection, BEGIN/COMMIT/ROLLBACK).
   * - If called INSIDE withConnection() (nested): uses SAVEPOINT/RELEASE SAVEPOINT/
   *   ROLLBACK TO SAVEPOINT on the existing connection instead of BEGIN/COMMIT/ROLLBACK.
   */
  async withTransaction<T>(
    callback: (connection: TenantScopedConnection) => Promise<T>,
  ): Promise<T> {
    return this.pool.withTransaction(callback);
  }
}

