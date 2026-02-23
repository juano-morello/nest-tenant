# TenantModule

The `TenantModule` is the main entry point for configuring multi-tenant isolation in your NestJS application.

## Import

```typescript
import { TenantModule } from '@juanomorello/nest-tenant';
```

## `TenantModule.forRoot(options)`

Register the module with static configuration.

```typescript
@Module({
  imports: [
    TenantModule.forRoot({
      resolver: { type: 'header' },
      database: { pool },
    }),
  ],
})
export class AppModule {}
```

**Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `options` | [`TenantModuleOptions`](/getting-started/configuration) | Full module configuration |

**Returns:** `DynamicModule`

### What It Registers

- `TenantStore` — AsyncLocalStorage-based tenant context store
- `SessionManager` — Manages `SET LOCAL` execution
- `ConnectionTracker` — Tracks active connections for graceful shutdown
- `TenantAwarePool` — Pool wrapper that applies tenant isolation
- `BypassService` — Manages bypass connections
- `TenantContext` — Public facade for tenant operations
- `BypassRLSInterceptor` — Global interceptor (via `APP_INTERCEPTOR`)
- `TenantGuard` — Global guard (via `APP_GUARD`, when `guard.enabled` is `true`)
- `TenantContextMiddleware` — Applied to all routes

## `TenantModule.forRootAsync(options)`

Register the module with async configuration (factory, class, or existing provider).

```typescript
TenantModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    resolver: { type: 'header' },
    database: {
      pool: new Pool({ connectionString: config.get('DATABASE_URL') }),
    },
  }),
});
```

**Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `options` | `TenantModuleAsyncOptions` | Async configuration options |

### `TenantModuleAsyncOptions`

```typescript
interface TenantModuleAsyncOptions extends Pick<ModuleMetadata, 'imports'> {
  inject?: any[];
  useFactory?: (...args: any[]) => TenantModuleOptions | Promise<TenantModuleOptions>;
  useClass?: Type<TenantModuleOptionsFactory>;
  useExisting?: Type<TenantModuleOptionsFactory>;
}
```

### `TenantModuleOptionsFactory`

```typescript
interface TenantModuleOptionsFactory {
  createTenantModuleOptions(): TenantModuleOptions | Promise<TenantModuleOptions>;
}
```

## Exported Types

```typescript
// Module
export { TenantModule } from '@juanomorello/nest-tenant';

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
} from '@juanomorello/nest-tenant';

// Strategies
export type { TenantIsolationStrategy } from '@juanomorello/nest-tenant';
export { RlsStrategy, SchemaStrategy, HybridStrategy } from '@juanomorello/nest-tenant';
export type { SchemaStrategyOptions } from '@juanomorello/nest-tenant';

// Constants
export {
  TENANT_MODULE_OPTIONS,
  TENANT_RESOLVER,
  TENANT_ISOLATION_STRATEGY,
  PUBLIC_ROUTE_KEY,
  BYPASS_RLS_KEY,
  DEFAULT_HEADER_NAME,
  DEFAULT_CLAIM_KEY,
  DEFAULT_SESSION_VARIABLE,
  DEFAULT_SUBDOMAIN_POSITION,
} from '@juanomorello/nest-tenant';
```

## PolicyBuilder {#policybuilder}

The `PolicyBuilder` provides a fluent API for generating PostgreSQL RLS policy SQL.

### Import

```typescript
import { PolicyBuilder } from '@juanomorello/nest-tenant/policy-builder';
```

### API

#### `PolicyBuilder.sessionVariable(variable)`

Create a new builder with the given session variable.

```typescript
const builder = PolicyBuilder.sessionVariable('app.current_tenant');
```

#### `builder.table(tableName)`

Start building a policy for a table. Returns a `TablePolicyBuilder`.

#### `TablePolicyBuilder` Methods

| Method | Description |
|--------|-------------|
| `.tenantColumn(column)` | Set the tenant column name (default: `'tenant_id'`) |
| `.forRole(role)` | Add a role this policy applies to |
| `.adminRole(role)` | Add an admin role that bypasses RLS |
| `.allowGlobalRows()` | Allow rows with NULL tenant column |
| `.policyName(name)` | Override the auto-generated policy name |
| `.command(cmd)` | Set SQL command scope (`'ALL'`, `'SELECT'`, `'INSERT'`, `'UPDATE'`, `'DELETE'`) |
| `.customUsing(expr)` | Custom USING expression |
| `.customWithCheck(expr)` | Custom WITH CHECK expression |
| `.disableRlsStatements()` | Skip ENABLE/FORCE RLS for this table |
| `.build()` | Finalize and return to parent `PolicyBuilder` |

#### `builder.toSQL()`

Generate all SQL statements as an array of strings.

#### `builder.toMigration(filePath)`

Write all SQL statements to a migration file with a timestamp header.

