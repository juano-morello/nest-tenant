# Multi-Strategy Isolation

The library supports multiple tenant data isolation strategies beyond the default Row-Level Security.

## Available Strategies

### RLS (Default)

Row-Level Security via `SET LOCAL set_config()`. This is the default strategy.

```typescript
TenantModule.forRoot({
  resolver: { type: 'header' },
  database: { pool },
  strategy: 'rls', // default — can be omitted
});
```

How it works:
```sql
BEGIN;
SELECT set_config('app.current_tenant', 'tenant_a', true);
-- All queries now filtered by RLS policies
COMMIT;
```

### Schema-per-Tenant

Each tenant's data lives in a dedicated PostgreSQL schema. Isolation is achieved by setting the connection's `search_path`.

```typescript
TenantModule.forRoot({
  resolver: { type: 'header' },
  database: { pool },
  strategy: 'schema',
  schema: {
    nameTemplate: 'tenant_{{tenantId}}', // default
    autoCreate: false,                    // default
    sharedSchema: 'public',              // default
  },
});
```

How it works:
```sql
BEGIN;
SET search_path = "tenant_acme", "public";
-- All queries now target the tenant's schema
COMMIT;
```

#### Schema Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `nameTemplate` | `string` | `'tenant_{{tenantId}}'` | Template for schema names. `{{tenantId}}` is replaced with the tenant ID. |
| `autoCreate` | `boolean` | `false` | Automatically create the schema if it doesn't exist. |
| `sharedSchema` | `string` | `'public'` | Shared schema appended to the search path for shared lookup tables. |

::: warning
Schema names must match `[a-z0-9_]`. If the resolved schema name contains invalid characters, a `TenantSessionError` is thrown.
:::

### Hybrid Strategy

Applies multiple strategies in sequence. Useful when you want both schema isolation AND RLS on the same connection.

```typescript
import {
  TenantModule,
  RlsStrategy,
  SchemaStrategy,
  HybridStrategy,
} from '@juanomorello/nest-tenant';

const schemaStrategy = new SchemaStrategy({
  nameTemplate: 'tenant_{{tenantId}}',
});

// You'll need to provide the SessionManager for RlsStrategy
// This is typically done via forRootAsync:
TenantModule.forRootAsync({
  useFactory: () => ({
    resolver: { type: 'header' },
    database: { pool },
    strategy: new HybridStrategy([schemaStrategy]),
  }),
});
```

## Custom Strategy

Implement the `TenantIsolationStrategy` interface for custom isolation logic:

```typescript
import { PoolClient } from 'pg';
import { TenantIsolationStrategy } from '@juanomorello/nest-tenant';

class CustomStrategy implements TenantIsolationStrategy {
  readonly name = 'custom';

  async applyIsolation(client: PoolClient, tenantId: string): Promise<void> {
    // Your custom isolation logic
    await client.query(
      `SET LOCAL my_app.tenant = '${tenantId}'`,
    );
  }
}

TenantModule.forRoot({
  resolver: { type: 'header' },
  database: { pool },
  strategy: new CustomStrategy(),
});
```

### `TenantIsolationStrategy` Interface

```typescript
interface TenantIsolationStrategy {
  /** Apply tenant isolation to a database connection. */
  applyIsolation(client: PoolClient, tenantId: string): Promise<void>;
  /** Strategy name for logging and events. */
  readonly name: string;
}
```

## Choosing a Strategy

| Strategy | Best For | Trade-offs |
|----------|----------|------------|
| **RLS** | Most applications | Simplest setup; requires RLS policies on every table |
| **Schema** | Strong isolation requirements | Physical separation; more complex migrations |
| **Hybrid** | Maximum security | Both schema + RLS; highest overhead |
| **Custom** | Unique requirements | Full control; you manage isolation |

