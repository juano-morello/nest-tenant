# Configuration

## TenantModuleOptions

The full configuration interface for `TenantModule.forRoot()`:

```typescript
interface TenantModuleOptions {
  resolver: ResolverConfig;
  database: {
    pool: Pool;
    sessionVariable?: string;       // default: 'app.current_tenant'
    maxTenantIdLength?: number;      // default: 256
    tenantIdValidator?: (id: string) => boolean;
    shutdownTimeoutMs?: number;      // default: 5000
  };
  guard?: {
    enabled?: boolean;               // default: true
    excludePaths?: Array<string | RegExp>;
    onMissingTenant?: 'throw' | 'skip'; // default: 'throw'
    httpStatus?: number;             // default: 403
  };
  bypass?: {
    auditEnabled?: boolean;          // default: true
  };
  strategy?: 'rls' | 'schema' | TenantIsolationStrategy;
  schema?: {
    nameTemplate?: string;           // default: 'tenant_{{tenantId}}'
    autoCreate?: boolean;            // default: false
    sharedSchema?: string;           // default: 'public'
  };
  context?: {
    propagateToLogs?: boolean;       // default: false (experimental)
  };
}
```

## Options Reference

### `resolver` <Badge type="danger" text="required" />

How to extract the tenant ID from each incoming request. See [Resolvers](/guides/resolvers) for details.

| Type | Description |
|------|-------------|
| `{ type: 'header' }` | Read from HTTP header (default: `x-tenant-id`) |
| `{ type: 'jwt' }` | Extract from JWT claim |
| `{ type: 'subdomain' }` | Extract from hostname subdomain |
| `{ type: 'custom' }` | Custom function or injectable class |

### `database` <Badge type="danger" text="required" />

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `pool` | `Pool` | — | A `pg.Pool` instance. The library does **not** create or own this pool. |
| `sessionVariable` | `string` | `'app.current_tenant'` | PostgreSQL session variable set via `set_config()`. Must be in `namespace.name` format. |
| `maxTenantIdLength` | `number` | `256` | Maximum allowed length for tenant IDs. Must be > 0. |
| `tenantIdValidator` | `(id: string) => boolean` | — | Custom validation function. Return `true` to accept, `false` to reject. |
| `shutdownTimeoutMs` | `number` | `5000` | Max time (ms) to wait for active connections to drain during `onModuleDestroy`. |

### `guard`

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | `boolean` | `true` | Whether to register `TenantGuard` as a global guard. |
| `excludePaths` | `Array<string \| RegExp>` | `[]` | URL paths that bypass the guard. Supports exact strings, trailing `*` wildcards, and `RegExp`. |
| `onMissingTenant` | `'throw' \| 'skip'` | `'throw'` | Behavior when no tenant is resolved on a non-public route. |
| `httpStatus` | `number` | `403` | HTTP status code for `TenantNotFoundError`. Must be 400–599. |

### `bypass`

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `auditEnabled` | `boolean` | `true` | Emit `tenant.bypass` event when `@BypassRLS()` is used. |

### `strategy`

| Value | Description |
|-------|-------------|
| `'rls'` | Row-Level Security via `SET LOCAL set_config()` (default) |
| `'schema'` | Schema-per-Tenant via `SET search_path` |
| Custom `TenantIsolationStrategy` | Your own implementation |

See [Multi-Strategy](/guides/multi-strategy) for details.

### `schema`

Only used when `strategy` is `'schema'`.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `nameTemplate` | `string` | `'tenant_{{tenantId}}'` | Template for schema names. Use `{{tenantId}}` as placeholder. |
| `autoCreate` | `boolean` | `false` | Auto-create schema if it doesn't exist. |
| `sharedSchema` | `string` | `'public'` | Shared schema appended to search path. |



## Async Configuration

Use `TenantModule.forRootAsync()` when options depend on other providers:

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { TenantModule } from '@juanomorello/nest-tenant';

@Module({
  imports: [
    ConfigModule.forRoot(),
    TenantModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        resolver: { type: 'header' },
        database: {
          pool: new Pool({
            connectionString: config.get('DATABASE_URL'),
          }),
        },
      }),
    }),
  ],
})
export class AppModule {}
```

### Using `useClass`

```typescript
import { Injectable } from '@nestjs/common';
import {
  TenantModuleOptionsFactory,
  TenantModuleOptions,
} from '@juanomorello/nest-tenant';

@Injectable()
class TenantConfigService implements TenantModuleOptionsFactory {
  createTenantModuleOptions(): TenantModuleOptions {
    return {
      resolver: { type: 'header' },
      database: {
        pool: new Pool({ connectionString: process.env.DATABASE_URL }),
      },
    };
  }
}

// In your module:
TenantModule.forRootAsync({
  useClass: TenantConfigService,
});
```

## Tenant ID Validation

You can add custom validation to reject invalid tenant IDs early:

```typescript
TenantModule.forRoot({
  resolver: { type: 'header' },
  database: {
    pool,
    maxTenantIdLength: 64,
    tenantIdValidator: (id) => /^[a-z0-9_-]+$/.test(id),
  },
});
```

::: warning
If the validator returns `false`, the tenant ID is treated as if it was not provided. The guard's `onMissingTenant` policy then applies.
:::

## Connection Tracking

The library tracks active database connections and drains them gracefully during shutdown:

```typescript
TenantModule.forRoot({
  resolver: { type: 'header' },
  database: {
    pool,
    shutdownTimeoutMs: 10000, // wait up to 10s for connections to drain
  },
});
```

When `onModuleDestroy` is called, the library waits for all active tenant-scoped connections to be released before allowing the application to shut down.