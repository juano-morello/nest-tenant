# Bypass RLS

The `@BypassRLS()` decorator allows specific controller methods to acquire database connections without tenant-scoped Row-Level Security.

## Overview

Sometimes you need to query across tenants — for admin dashboards, analytics, or background jobs. The `@BypassRLS()` decorator enables this while maintaining audit trails.

## Setup

The `BypassRLSInterceptor` is registered automatically as a global interceptor when `TenantModule` is imported. No additional setup is needed.

## Usage

### `withBypassConnection()` (Recommended)

```typescript
import { Controller, Get } from '@nestjs/common';
import { BypassRLS, TenantContext } from '@juanomorello/nest-tenant';

@Controller('admin')
export class AdminController {
  constructor(private readonly tenant: TenantContext) {}

  @Get('stats')
  @BypassRLS()
  async getGlobalStats() {
    return this.tenant.withBypassConnection(async (client) => {
      const result = await client.query(
        'SELECT tenant_id, COUNT(*) FROM orders GROUP BY tenant_id',
      );
      return result.rows;
    });
  }
}
```

`withBypassConnection()` automatically releases the connection when the callback completes, even if it throws.

### `getBypassConnection()` (Deprecated)

```typescript
@Get('stats')
@BypassRLS()
async getGlobalStats() {
  const client = await this.tenant.getBypassConnection();
  try {
    const result = await client.query('SELECT COUNT(*) FROM orders');
    return result.rows;
  } finally {
    client.release();
  }
}
```

::: danger Deprecated
`getBypassConnection()` is deprecated. Use `withBypassConnection()` instead to avoid connection leaks.
:::

## Audit Events

When `bypass.auditEnabled` is `true` (default), a `tenant.bypass` event is emitted every time a bypass connection is acquired:

```typescript
import { OnEvent } from '@nestjs/event-emitter';
import { TENANT_BYPASS, TenantBypassEvent } from '@juanomorello/nest-tenant';

@Injectable()
class AuditService {
  @OnEvent(TENANT_BYPASS)
  handleBypass(event: TenantBypassEvent) {
    console.log(
      `Bypass by ${event.className}.${event.method}`,
      `tenant: ${event.tenantId}`,
    );
  }
}
```

The `TenantBypassEvent` payload:

| Field | Type | Description |
|-------|------|-------------|
| `tenantId` | `string \| null` | Current tenant ID (null if on a public route) |
| `method` | `string` | Controller method name |
| `className` | `string` | Controller class name |
| `requestId` | `string` | Unique request identifier |
| `timestamp` | `Date` | When the bypass occurred |

## Disabling Audit

```typescript
TenantModule.forRoot({
  resolver: { type: 'header' },
  database: { pool },
  bypass: { auditEnabled: false },
});
```

## Security Considerations

::: warning
- Only use `@BypassRLS()` on routes that genuinely need cross-tenant access
- Always enable audit events in production
- Consider adding authorization checks (e.g., admin role) on bypass routes
- The decorator only works on controller methods — it cannot be applied to services
:::

## Without `@BypassRLS()`

If you call `getBypassConnection()` or `withBypassConnection()` without the `@BypassRLS()` decorator, the interceptor will not set the bypass flag and the connection will still have RLS applied.

