# Errors

The library provides three custom error classes for tenant-related failures. All extend `HttpException` from `@nestjs/common`.

## Import

```typescript
import {
  TenantNotFoundError,
  TenantForbiddenError,
  TenantSessionError,
} from '@juanomorello/nest-tenant';
```

## `TenantNotFoundError`

Thrown when a tenant ID is required but not available.

### When It's Thrown

- `TenantContext.getId()` called without an active tenant context
- `TenantContext.getConnection()` called without a tenant
- `TenantGuard` rejects a request when `onMissingTenant: 'throw'`
- `@CurrentTenant()` decorator used on a request without a tenant

### HTTP Status

Configurable via `guard.httpStatus` (default: **403**). Must be between 400 and 599.

```typescript
TenantModule.forRoot({
  resolver: { type: 'header' },
  database: { pool },
  guard: { httpStatus: 401 }, // Unauthorized
});
```

### Constructor

```typescript
new TenantNotFoundError(httpStatus?: number)
```

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `httpStatus` | `number` | `403` | HTTP status code (400–599) |

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `message` | `string` | `'Tenant not found'` |
| `name` | `string` | `'TenantNotFoundError'` |

---

## `TenantForbiddenError`

Thrown when a tenant operation is explicitly forbidden. Reserved for future use with tenant allowlists.

### HTTP Status

Always **403 Forbidden**.

### Constructor

```typescript
new TenantForbiddenError(message?: string)
```

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `message` | `string` | `'Tenant access forbidden'` | Error message |

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `message` | `string` | Custom or default message |
| `name` | `string` | `'TenantForbiddenError'` |

---

## `TenantSessionError`

Thrown when setting the PostgreSQL session variable fails (e.g., `SET LOCAL set_config()` fails).

### When It's Thrown

- `SessionManager` fails to execute `SET LOCAL` on a connection
- Schema strategy fails to set `search_path`
- Any strategy's `applyIsolation()` throws

### HTTP Status

Always **500 Internal Server Error**.

### Constructor

```typescript
new TenantSessionError(sessionVariable: string, cause?: Error)
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `sessionVariable` | `string` | The session variable that failed to be set |
| `cause` | `Error` | Optional: the underlying database error |

### Properties

| Property | Type | Description |
|----------|------|-------------|
| `message` | `string` | `'Failed to set tenant session variable: <variable>'` |
| `name` | `string` | `'TenantSessionError'` |
| `sessionVariable` | `string` | The session variable that failed |
| `cause` | `Error \| undefined` | The underlying error |

## Error Handling

Use NestJS exception filters to customize error responses:

```typescript
import { ExceptionFilter, Catch, ArgumentsHost } from '@nestjs/common';
import { TenantNotFoundError } from '@juanomorello/nest-tenant';

@Catch(TenantNotFoundError)
export class TenantNotFoundFilter implements ExceptionFilter {
  catch(exception: TenantNotFoundError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    response.status(exception.getStatus()).json({
      error: 'tenant_not_found',
      message: 'Please provide a valid tenant ID',
    });
  }
}
```

::: tip
The `tenant.error` event is emitted for all tenant errors, so you can also handle errors globally via the event system. See [Events](/guides/events).
:::

