import { AsyncLocalStorage } from 'async_hooks';
import { Injectable } from '@nestjs/common';
import { TenantNotFoundError } from '../errors/tenant-not-found.error';
import { TenantScopedConnection } from '../interfaces/tenant-scoped-connection.interface';

/**
 * Data held in AsyncLocalStorage for the lifetime of a single request.
 * This is an internal type — consumers use TenantContext (the public service).
 */
export interface TenantStoreData {
  /** Resolved tenant ID, or null if resolution returned null. */
  tenantId: string | null;
  /** Set to true by BypassRLSInterceptor when @BypassRLS() is active. */
  bypassRLS: boolean;
  /** Unique request identifier for audit/tracing. */
  requestId: string;
  /** Handler method name that activated the bypass (set by BypassRLSInterceptor). */
  bypassMethod?: string;
  /** Controller class name that activated the bypass (set by BypassRLSInterceptor). */
  bypassClassName?: string;
  /** Active connection for the current request scope (set by withConnection). */
  activeConnection?: TenantScopedConnection;
}

/**
 * Internal AsyncLocalStorage wrapper for tenant context propagation.
 * This is a leaf-node service with zero injected dependencies.
 *
 * NOT exported from the public API (index.ts).
 */
@Injectable()
export class TenantStore {
  private readonly storage = new AsyncLocalStorage<TenantStoreData>();

  /**
   * Enter a new ALS context with the given store data.
   * The callback (and everything it calls) will see this context.
   */
  run<T>(data: TenantStoreData, callback: () => T): T {
    return this.storage.run(data, callback);
  }

  /**
   * Get the current tenant ID.
   * @throws TenantNotFoundError if no context or tenantId is null.
   */
  getId(): string {
    const data = this.storage.getStore();
    if (!data || data.tenantId === null) {
      throw new TenantNotFoundError();
    }
    return data.tenantId;
  }

  /**
   * Get the current tenant ID, or null if not available.
   * Does NOT throw — safe for optional tenant checks.
   */
  getIdOrNull(): string | null {
    const data = this.storage.getStore();
    return data?.tenantId ?? null;
  }

  /**
   * Check whether a tenant context is active and has a non-null tenant ID.
   */
  hasTenant(): boolean {
    const data = this.storage.getStore();
    return data !== undefined && data.tenantId !== null;
  }

  /**
   * Set the bypass RLS flag in the current context.
   * Called by BypassRLSInterceptor.
   */
  setBypass(active: boolean): void {
    const data = this.storage.getStore();
    if (data) {
      data.bypassRLS = active;
    }
  }

  /**
   * Check whether RLS bypass is currently active.
   */
  isBypassActive(): boolean {
    const data = this.storage.getStore();
    return data?.bypassRLS ?? false;
  }

  /**
   * Get the request ID for the current context.
   * Returns 'unknown' if no context is active.
   */
  getRequestId(): string {
    const data = this.storage.getStore();
    return data?.requestId ?? 'unknown';
  }

  /**
   * Store the handler method name and controller class name that activated the bypass.
   * Called by BypassRLSInterceptor alongside setBypass(true).
   */
  setBypassMetadata(method: string, className: string): void {
    const data = this.storage.getStore();
    if (data) {
      data.bypassMethod = method;
      data.bypassClassName = className;
    }
  }

  /**
   * Get the handler method name that activated the bypass.
   * Returns undefined if no bypass metadata has been set.
   */
  getBypassMethod(): string | undefined {
    const data = this.storage.getStore();
    return data?.bypassMethod;
  }

  /**
   * Get the controller class name that activated the bypass.
   * Returns undefined if no bypass metadata has been set.
   */
  getBypassClassName(): string | undefined {
    const data = this.storage.getStore();
    return data?.bypassClassName;
  }

  /**
   * Set the active connection for the current request scope.
   * Called by withConnection() to enable nested savepoint detection.
   */
  setActiveConnection(connection: TenantScopedConnection | undefined): void {
    const data = this.storage.getStore();
    if (data) {
      data.activeConnection = connection;
    }
  }

  /**
   * Get the active connection for the current request scope.
   * Returns undefined if no connection is currently active.
   * Used by withTransaction() to detect nesting.
   */
  getActiveConnection(): TenantScopedConnection | undefined {
    const data = this.storage.getStore();
    return data?.activeConnection;
  }
}

