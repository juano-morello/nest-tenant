import { ModuleMetadata, Type } from '@nestjs/common';
import { Pool } from 'pg';
import { TenantResolver } from './tenant-resolver.interface';
import { TenantRequest } from './tenant-request.interface';
import { TenantIsolationStrategy } from '../strategies/strategy.interface';

// ─── Resolver Configs ─────────────────────────────────────────────

/** Extract tenant ID from a specific HTTP request header. */
export interface HeaderResolverConfig {
  type: 'header';
  /** Header name to read. Default: `'x-tenant-id'`. Compared case-insensitively. */
  headerName?: string;
}

/** Extract tenant ID from a signed or unsigned JWT claim. */
export interface JwtResolverConfig {
  type: 'jwt';
  /** Dot-path to the claim containing the tenant ID. Default: `'tenantId'`. */
  claimKey?: string;
  /**
   * Secret or public key for token verification.
   * Omit to skip verification (assumes upstream guard already verified).
   */
  jwtSecret?: string | Buffer;
}

/** Extract tenant ID from the leftmost (or Nth) subdomain segment. */
export interface SubdomainResolverConfig {
  type: 'subdomain';
  /** Zero-based subdomain segment index. Default: `0` (leftmost). */
  position?: number;
}

/**
 * Provide a custom resolver — either a plain function or a NestJS injectable class.
 * Class-based resolvers support full dependency injection.
 */
export interface CustomResolverConfig {
  type: 'custom';
  resolver: TenantResolverFn | Type<TenantResolver>;
}

/** Plain function resolver signature. */
export type TenantResolverFn = (
  request: TenantRequest,
) => string | null | Promise<string | null>;

/** Union of all resolver configurations. */
export type ResolverConfig =
  | HeaderResolverConfig
  | JwtResolverConfig
  | SubdomainResolverConfig
  | CustomResolverConfig;

// ─── Module Options ───────────────────────────────────────────────

export interface TenantModuleOptions {
  /** How to extract the tenant ID from each incoming request. */
  resolver: ResolverConfig;

  /** PostgreSQL connection and session variable settings. */
  database: {
    /** A `pg.Pool` instance. The library does NOT create or own this pool. */
    pool: Pool;
    /**
     * PostgreSQL session variable name set via `set_config()`.
     * Must be a custom variable in `namespace.name` format.
     * Default: `'app.current_tenant'`.
     */
    sessionVariable?: string;
    /**
     * Maximum allowed length for tenant IDs.
     * Must be greater than 0. Default: `256`.
     */
    maxTenantIdLength?: number;
    /**
     * Custom validation function for tenant IDs.
     * Return `true` to accept, `false` to reject.
     * If the function throws, the error is wrapped in a `TenantSessionError`.
     */
    tenantIdValidator?: (tenantId: string) => boolean;
    /**
     * Maximum time in milliseconds to wait for active connections to drain
     * during module shutdown (`onModuleDestroy`).
     * Default: `5000`.
     */
    shutdownTimeoutMs?: number;
  };

  /** Tenant guard behavior. */
  guard?: {
    /** Whether to register TenantGuard as a global guard. Default: `true`. */
    enabled?: boolean;
    /** URL paths that bypass the guard entirely (no decorator needed). Supports exact strings, wildcard patterns, and RegExp. */
    excludePaths?: Array<string | RegExp>;
    /**
     * What to do when no tenant is resolved on a non-public route.
     * - `'throw'` (default): throw `TenantNotFoundError` (HTTP 403).
     * - `'skip'`: allow the request through without tenant context.
     */
    onMissingTenant?: 'throw' | 'skip';
    /**
     * HTTP status code for `TenantNotFoundError` when the guard rejects a request.
     * Must be a valid HTTP error status code (400–599).
     * Default: `403` (Forbidden).
     */
    httpStatus?: number;
  };

  /** RLS bypass settings. */
  bypass?: {
    /** Emit `tenant.bypass` event when `@BypassRLS()` is used. Default: `true`. */
    auditEnabled?: boolean;
  };

  /**
   * Tenant data isolation strategy.
   *
   * - `'rls'` (default): Row-Level Security via `SET LOCAL set_config()`.
   * - `'schema'`: Schema-per-Tenant via `SET search_path`.
   * - A custom {@link TenantIsolationStrategy} instance.
   *
   * When omitted, defaults to `'rls'` for backward compatibility.
   */
  strategy?: 'rls' | 'schema' | TenantIsolationStrategy;

  /** Schema-per-Tenant configuration. Only used when `strategy` is `'schema'`. */
  schema?: {
    /**
     * Template for generating schema names from tenant IDs.
     * Use `{{tenantId}}` as the placeholder.
     * Default: `'tenant_{{tenantId}}'`
     */
    nameTemplate?: string;
    /**
     * If `true`, automatically create the schema when it does not exist.
     * Default: `false`
     */
    autoCreate?: boolean;
    /**
     * Shared schema appended to the search path.
     * Default: `'public'`
     */
    sharedSchema?: string;
  };

  /** Context propagation settings. */
  context?: {
    /**
     * Add `tenant_id` to structured log context (Pino/Winston). Default: `false`.
     *
     * @experimental This feature is not yet implemented and may change in a future release.
     */
    propagateToLogs?: boolean;
  };
}

// ─── Async Module Options ─────────────────────────────────────────

export interface TenantModuleOptionsFactory {
  createTenantModuleOptions():
    | TenantModuleOptions
    | Promise<TenantModuleOptions>;
}

export interface TenantModuleAsyncOptions
  extends Pick<ModuleMetadata, 'imports'> {
  /** Tokens to inject into the factory function. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inject?: any[];
  /** Factory function returning module options. */
  useFactory?: (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ...args: any[]
  ) => TenantModuleOptions | Promise<TenantModuleOptions>;
  /** Class that implements TenantModuleOptionsFactory. Instantiated by NestJS DI. */
  useClass?: Type<TenantModuleOptionsFactory>;
  /** Existing provider that implements TenantModuleOptionsFactory. */
  useExisting?: Type<TenantModuleOptionsFactory>;
}

