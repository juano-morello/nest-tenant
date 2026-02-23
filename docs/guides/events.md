# Events

The library emits lifecycle events via `@nestjs/event-emitter`, allowing you to build audit logs, monitoring, and custom integrations.

## Prerequisites

`@nestjs/event-emitter` is a dependency of `@juanomorello/nest-tenant` and is configured automatically. You can subscribe to events using the `@OnEvent()` decorator.

## Event Types

### `tenant.resolved`

Emitted after a tenant ID is successfully extracted from a request.

```typescript
import { OnEvent } from '@nestjs/event-emitter';
import { TENANT_RESOLVED, TenantResolvedEvent } from '@juanomorello/nest-tenant';

@Injectable()
class TenantLogger {
  @OnEvent(TENANT_RESOLVED)
  handle(event: TenantResolvedEvent) {
    console.log(`Tenant ${event.tenantId} resolved via ${event.resolver}`);
  }
}
```

**Payload: `TenantResolvedEvent`**

| Field | Type | Description |
|-------|------|-------------|
| `tenantId` | `string` | The resolved tenant ID |
| `resolver` | `string` | Name of the resolver class (e.g., `'HeaderResolver'`) |
| `requestId` | `string` | Unique request identifier |
| `timestamp` | `Date` | When the event occurred |

### `tenant.bypass`

Emitted when a `@BypassRLS()` connection is acquired.

```typescript
import { TENANT_BYPASS, TenantBypassEvent } from '@juanomorello/nest-tenant';

@OnEvent(TENANT_BYPASS)
handleBypass(event: TenantBypassEvent) {
  console.log(`Bypass: ${event.className}.${event.method}`);
}
```

**Payload: `TenantBypassEvent`**

| Field | Type | Description |
|-------|------|-------------|
| `tenantId` | `string \| null` | Current tenant ID (null on public routes) |
| `method` | `string` | Controller method name |
| `className` | `string` | Controller class name |
| `requestId` | `string` | Unique request identifier |
| `timestamp` | `Date` | When the bypass occurred |

### `tenant.error`

Emitted when tenant resolution or session management fails.

```typescript
import { TENANT_ERROR, TenantErrorEvent } from '@juanomorello/nest-tenant';

@OnEvent(TENANT_ERROR)
handleError(event: TenantErrorEvent) {
  console.error(`Tenant error: ${event.error.message}`);
}
```

**Payload: `TenantErrorEvent`**

| Field | Type | Description |
|-------|------|-------------|
| `error` | `Error` | The error that occurred |
| `requestId` | `string` | Unique request identifier |
| `timestamp` | `Date` | When the error occurred |

### `tenant.session.set`

Emitted after `SET LOCAL` is executed on a database connection.

```typescript
import { TENANT_SESSION_SET, TenantSessionSetEvent } from '@juanomorello/nest-tenant';

@OnEvent(TENANT_SESSION_SET)
handleSessionSet(event: TenantSessionSetEvent) {
  console.log(`Session set for tenant ${event.tenantId} on connection ${event.connectionId}`);
}
```

**Payload: `TenantSessionSetEvent`**

| Field | Type | Description |
|-------|------|-------------|
| `tenantId` | `string` | The tenant ID set on the connection |
| `connectionId` | `number` | Internal pg.PoolClient process ID |
| `sessionVariable` | `string` | The session variable name |
| `timestamp` | `Date` | When the session was set |

## Event Constants

Import event name constants for type-safe subscriptions:

```typescript
import {
  TENANT_RESOLVED,    // 'tenant.resolved'
  TENANT_BYPASS,      // 'tenant.bypass'
  TENANT_ERROR,       // 'tenant.error'
  TENANT_SESSION_SET, // 'tenant.session.set'
} from '@juanomorello/nest-tenant';
```

## Example: Audit Logger

```typescript
import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  TENANT_RESOLVED, TenantResolvedEvent,
  TENANT_BYPASS, TenantBypassEvent,
  TENANT_ERROR, TenantErrorEvent,
} from '@juanomorello/nest-tenant';

@Injectable()
export class TenantAuditService {
  @OnEvent(TENANT_RESOLVED)
  onResolved(event: TenantResolvedEvent) {
    // Log to your audit system
  }

  @OnEvent(TENANT_BYPASS)
  onBypass(event: TenantBypassEvent) {
    // Alert on bypass usage
  }

  @OnEvent(TENANT_ERROR)
  onError(event: TenantErrorEvent) {
    // Track error rates per tenant
  }
}
```

