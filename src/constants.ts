/** Provider token for TenantModuleOptions. */
export const TENANT_MODULE_OPTIONS = Symbol('TENANT_MODULE_OPTIONS');

/** Provider token for the resolved TenantResolver instance. */
export const TENANT_RESOLVER = Symbol('TENANT_RESOLVER');

/** Metadata key set by @PublicRoute() decorator. */
export const PUBLIC_ROUTE_KEY = 'NEST_TENANT_PUBLIC_ROUTE';

/** Metadata key set by @BypassRLS() decorator. */
export const BYPASS_RLS_KEY = 'NEST_TENANT_BYPASS_RLS';

/** Default HTTP header for the header resolver. */
export const DEFAULT_HEADER_NAME = 'x-tenant-id';

/** Default JWT claim key for the JWT resolver. */
export const DEFAULT_CLAIM_KEY = 'tenantId';

/** Default PostgreSQL session variable name. */
export const DEFAULT_SESSION_VARIABLE = 'app.current_tenant';

/** Default subdomain position (leftmost). */
export const DEFAULT_SUBDOMAIN_POSITION = 0;

/** Provider token for the TenantIsolationStrategy instance. */
export const TENANT_ISOLATION_STRATEGY = Symbol('TENANT_ISOLATION_STRATEGY');

