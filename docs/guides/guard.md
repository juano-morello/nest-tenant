# Tenant Guard

The `TenantGuard` is a global NestJS guard that ensures a tenant context is present on protected routes.

## Overview

When `guard.enabled` is `true` (the default), `TenantGuard` is registered as a global guard via `APP_GUARD`. It runs after the middleware resolves the tenant ID and enforces that non-public routes have a valid tenant context.

## Check Order

The guard evaluates in this order:

1. **`@PublicRoute()` metadata** — If the handler or class is decorated with `@PublicRoute()`, the request is allowed.
2. **`excludePaths`** — If the request URL matches any exclude pattern, the request is allowed.
3. **`TenantStore.hasTenant()`** — If a tenant ID was resolved, the request is allowed.
4. **`onMissingTenant` policy** — If `'throw'` (default), throws `TenantNotFoundError`. If `'skip'`, allows the request.

## Configuration

```typescript
TenantModule.forRoot({
  resolver: { type: 'header' },
  database: { pool },
  guard: {
    enabled: true,                    // default
    excludePaths: ['/health', '/api/public/*'],
    onMissingTenant: 'throw',         // default
    httpStatus: 403,                  // default
  },
});
```

## Excluding Paths

The `excludePaths` option supports three pattern types:

### Exact Match

```typescript
excludePaths: ['/health', '/api/docs']
```

### Wildcard

Trailing `*` matches any suffix:

```typescript
excludePaths: ['/api/public/*']
// Matches: /api/public/health, /api/public/docs/swagger
```

### RegExp

```typescript
excludePaths: [/^\/health$/, /^\/api\/v\d+\/public/]
```

## Using `@PublicRoute()`

Mark individual routes or entire controllers as public:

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

// Or mark the entire controller:
@PublicRoute()
@Controller('public')
export class PublicController {
  @Get('info')
  getInfo() {
    return { version: '1.0.0' };
  }
}
```

## `onMissingTenant` Behavior

### `'throw'` (default)

Throws `TenantNotFoundError` with the configured HTTP status code:

```typescript
guard: {
  onMissingTenant: 'throw',
  httpStatus: 403, // default
}
```

### `'skip'`

Allows the request through without a tenant context. Useful for routes that optionally use tenant data:

```typescript
guard: {
  onMissingTenant: 'skip',
}
```

::: warning
When using `'skip'`, always check `TenantContext.hasTenant()` before calling `getId()` or `getConnection()` — they will throw if no tenant is present.
:::

## Disabling the Guard

To disable the global guard entirely:

```typescript
TenantModule.forRoot({
  resolver: { type: 'header' },
  database: { pool },
  guard: { enabled: false },
});
```

When disabled, no `APP_GUARD` is registered. You can still use `TenantContext.hasTenant()` to check for tenant presence manually.

## Custom HTTP Status

Configure the HTTP status code returned when the guard rejects a request:

```typescript
guard: {
  httpStatus: 401, // Unauthorized instead of Forbidden
}
```

The status code must be between 400 and 599.

