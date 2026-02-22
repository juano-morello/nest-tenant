// Module
export { TenantModule } from './tenant.module';

// Context
export { TenantContext } from './context/tenant-context.service';

// Interfaces
export type {
  TenantModuleOptions,
  TenantModuleAsyncOptions,
  TenantModuleOptionsFactory,
  HeaderResolverConfig,
  JwtResolverConfig,
  SubdomainResolverConfig,
  CustomResolverConfig,
  TenantResolverFn,
  ResolverConfig,
  TenantResolver,
  TenantRequest,
  TenantScopedConnection,
} from './interfaces';

// Constants
export {
  TENANT_MODULE_OPTIONS,
  TENANT_RESOLVER,
  PUBLIC_ROUTE_KEY,
  BYPASS_RLS_KEY,
  DEFAULT_HEADER_NAME,
  DEFAULT_CLAIM_KEY,
  DEFAULT_SESSION_VARIABLE,
  DEFAULT_SUBDOMAIN_POSITION,
} from './constants';

// Errors
export {
  TenantNotFoundError,
  TenantForbiddenError,
  TenantSessionError,
} from './errors';

// Events
export {
  TENANT_RESOLVED,
  TENANT_BYPASS,
  TENANT_ERROR,
  TENANT_SESSION_SET,
} from './events/tenant.events';

export type {
  TenantResolvedEvent,
  TenantBypassEvent,
  TenantErrorEvent,
  TenantSessionSetEvent,
} from './events/tenant.events';

// Resolvers
export {
  HeaderResolver,
  JwtResolver,
  SubdomainResolver,
  ResolverFactory,
} from './resolvers';

// Decorators
export { CurrentTenant } from './decorators/current-tenant.decorator';
export { PublicRoute } from './decorators/public-route.decorator';
export { BypassRLS } from './decorators/bypass-rls.decorator';

// Guards
export { TenantGuard } from './guards/tenant.guard';

// Interceptors
export { BypassRLSInterceptor } from './interceptors/bypass-rls.interceptor';

// Adapters
export type { TenantOrmAdapter } from './adapters';

