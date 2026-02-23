# Decorators

The library provides three decorators for controlling tenant behavior at the controller and method level.

## `@CurrentTenant()`

Parameter decorator that injects the current tenant ID into a controller method parameter.

### Import

```typescript
import { CurrentTenant } from '@juanomorello/nest-tenant';
```

### Usage

```typescript
import { Controller, Get } from '@nestjs/common';
import { CurrentTenant } from '@juanomorello/nest-tenant';

@Controller('orders')
export class OrderController {
  @Get()
  findAll(@CurrentTenant() tenantId: string) {
    // tenantId is the resolved tenant ID
    return this.orderService.findAll(tenantId);
  }
}
```

### Behavior

- Reads the tenant ID from the `AsyncLocalStorage` context via `TenantStore`
- **Throws** `TenantNotFoundError` if no tenant context is active
- Equivalent to calling `TenantContext.getId()` but available as a parameter decorator

### Metadata Key

```typescript
// No custom metadata — uses NestJS createParamDecorator() internally
```

---

## `@PublicRoute()`

Method or class decorator that marks routes as public — exempt from the `TenantGuard`.

### Import

```typescript
import { PublicRoute } from '@juanomorello/nest-tenant';
```

### Usage on a Method

```typescript
import { Controller, Get } from '@nestjs/common';
import { PublicRoute } from '@juanomorello/nest-tenant';

@Controller('health')
export class HealthController {
  @Get()
  @PublicRoute()
  check() {
    return { status: 'ok' };
  }
}
```

### Usage on a Class

```typescript
@PublicRoute()
@Controller('public')
export class PublicController {
  @Get('info')
  getInfo() {
    return { version: '1.0.0' };
  }

  @Get('docs')
  getDocs() {
    return { url: '/api/docs' };
  }
}
```

### Behavior

- Sets `PUBLIC_ROUTE_KEY` metadata to `true` via `Reflector`
- The `TenantGuard` checks this metadata **first** before any other logic
- When applied to a class, all methods in that controller are public
- Can be combined with `@BypassRLS()` for admin routes that also bypass RLS

### Metadata Key

```typescript
import { PUBLIC_ROUTE_KEY } from '@juanomorello/nest-tenant';
// PUBLIC_ROUTE_KEY = 'IS_PUBLIC_ROUTE'
```

---

## `@BypassRLS()`

Method decorator that enables RLS bypass for the decorated handler. Works with `BypassRLSInterceptor`.

### Import

```typescript
import { BypassRLS } from '@juanomorello/nest-tenant';
```

### Usage

```typescript
import { Controller, Get } from '@nestjs/common';
import { BypassRLS, TenantContext } from '@juanomorello/nest-tenant';

@Controller('admin')
export class AdminController {
  constructor(private readonly tenant: TenantContext) {}

  @Get('all-orders')
  @BypassRLS()
  async getAllOrders() {
    return this.tenant.withBypassConnection(async (client) => {
      const result = await client.query('SELECT * FROM orders');
      return result.rows;
    });
  }
}
```

### Behavior

- Sets `BYPASS_RLS_KEY` metadata to `true` via `Reflector`
- The global `BypassRLSInterceptor` reads this metadata and sets a bypass flag in the request context
- `withBypassConnection()` and `getBypassConnection()` check this flag before proceeding
- If `bypass.auditEnabled` is `true`, a `tenant.bypass` event is emitted

### Metadata Key

```typescript
import { BYPASS_RLS_KEY } from '@juanomorello/nest-tenant';
// BYPASS_RLS_KEY = 'BYPASS_RLS'
```

::: warning
`@BypassRLS()` only works on **controller methods** — it cannot be applied to services or standalone functions. The interceptor must be able to read the handler metadata.
:::

