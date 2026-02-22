// ─── Event Name Constants ─────────────────────────────────────────

export const TENANT_RESOLVED = 'tenant.resolved' as const;
export const TENANT_BYPASS = 'tenant.bypass' as const;
export const TENANT_ERROR = 'tenant.error' as const;
export const TENANT_SESSION_SET = 'tenant.session.set' as const;

// ─── Payload Interfaces ──────────────────────────────────────────

/** Emitted after a tenant ID is successfully extracted from a request. */
export interface TenantResolvedEvent {
  tenantId: string;
  /** Name of the resolver class that extracted the tenant. */
  resolver: string;
  requestId: string;
  timestamp: Date;
}

/** Emitted when a @BypassRLS() connection is acquired. */
export interface TenantBypassEvent {
  /** May be null if bypass is used on a @PublicRoute() with no tenant. */
  tenantId: string | null;
  /** Name of the controller method decorated with @BypassRLS(). */
  method: string;
  /** Name of the controller class. */
  className: string;
  requestId: string;
  timestamp: Date;
}

/** Emitted when tenant resolution or session management fails. */
export interface TenantErrorEvent {
  error: Error;
  requestId: string;
  timestamp: Date;
}

/** Emitted after SET LOCAL is executed on a connection. */
export interface TenantSessionSetEvent {
  tenantId: string;
  /** Internal pg.PoolClient identifier (processID). */
  connectionId: number;
  sessionVariable: string;
  timestamp: Date;
}

