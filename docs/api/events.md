# Events API Reference

Complete API reference for the tenant lifecycle events emitted via `@nestjs/event-emitter`.

## Event Constants

```typescript
import {
  TENANT_RESOLVED,    // 'tenant.resolved'
  TENANT_BYPASS,      // 'tenant.bypass'
  TENANT_ERROR,       // 'tenant.error'
  TENANT_SESSION_SET, // 'tenant.session.set'
} from '@juanomorello/nest-tenant';
```

## Payload Interfaces

### `TenantResolvedEvent`

Emitted after tenant ID extraction succeeds.

```typescript
interface TenantResolvedEvent {
  /** The resolved tenant ID */
  tenantId: string;
  /** Resolver class name (e.g., 'HeaderResolver') */
  resolver: string;
  /** Unique request identifier */
  requestId: string;
  /** Event timestamp */
  timestamp: Date;
}
```

**Event name:** `TENANT_RESOLVED` (`'tenant.resolved'`)

---

### `TenantBypassEvent`

Emitted when a `@BypassRLS()` connection is acquired.

```typescript
interface TenantBypassEvent {
  /** Current tenant ID (null on public routes) */
  tenantId: string | null;
  /** Controller method name */
  method: string;
  /** Controller class name */
  className: string;
  /** Unique request identifier */
  requestId: string;
  /** Event timestamp */
  timestamp: Date;
}
```

**Event name:** `TENANT_BYPASS` (`'tenant.bypass'`)

::: tip
This event is only emitted when `bypass.auditEnabled` is `true` (the default).
:::

---

### `TenantErrorEvent`

Emitted when tenant resolution or session management fails.

```typescript
interface TenantErrorEvent {
  /** The error that occurred */
  error: Error;
  /** Unique request identifier */
  requestId: string;
  /** Event timestamp */
  timestamp: Date;
}
```

**Event name:** `TENANT_ERROR` (`'tenant.error'`)

---

### `TenantSessionSetEvent`

Emitted after `SET LOCAL` is successfully executed on a database connection.

```typescript
interface TenantSessionSetEvent {
  /** The tenant ID set on the connection */
  tenantId: string;
  /** Internal pg.PoolClient process ID */
  connectionId: number;
  /** The session variable name (e.g., 'app.current_tenant') */
  sessionVariable: string;
  /** Event timestamp */
  timestamp: Date;
}
```

**Event name:** `TENANT_SESSION_SET` (`'tenant.session.set'`)

## Subscribing to Events

Use the `@OnEvent()` decorator from `@nestjs/event-emitter`:

```typescript
import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  TENANT_RESOLVED,
  TENANT_BYPASS,
  TENANT_ERROR,
  TENANT_SESSION_SET,
  TenantResolvedEvent,
  TenantBypassEvent,
  TenantErrorEvent,
  TenantSessionSetEvent,
} from '@juanomorello/nest-tenant';

@Injectable()
export class TenantEventListener {
  @OnEvent(TENANT_RESOLVED)
  onResolved(event: TenantResolvedEvent) { /* ... */ }

  @OnEvent(TENANT_BYPASS)
  onBypass(event: TenantBypassEvent) { /* ... */ }

  @OnEvent(TENANT_ERROR)
  onError(event: TenantErrorEvent) { /* ... */ }

  @OnEvent(TENANT_SESSION_SET)
  onSessionSet(event: TenantSessionSetEvent) { /* ... */ }
}
```

::: info
`@nestjs/event-emitter` is a dependency of `@juanomorello/nest-tenant` and is configured automatically. No additional setup is required.
:::

## Wildcard Subscriptions

Subscribe to all tenant events using a wildcard:

```typescript
@OnEvent('tenant.*')
onAnyTenantEvent(event: unknown) {
  // Handles all tenant.* events
}
```

