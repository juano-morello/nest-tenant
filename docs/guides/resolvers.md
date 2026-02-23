# Resolvers

Resolvers extract the tenant ID from each incoming HTTP request. The library ships with four resolver types.

## Header Resolver

Reads the tenant ID from an HTTP request header.

```typescript
TenantModule.forRoot({
  resolver: { type: 'header', headerName: 'x-tenant-id' },
  database: { pool },
});
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `headerName` | `string` | `'x-tenant-id'` | Header name (compared case-insensitively) |

::: tip
The header resolver is the simplest option and works well for internal APIs and service-to-service communication.
:::

## JWT Resolver

Extracts the tenant ID from a JWT claim. Supports both signed and unsigned tokens.

```typescript
TenantModule.forRoot({
  resolver: {
    type: 'jwt',
    claimKey: 'tenantId',
    jwtSecret: process.env.JWT_SECRET,
  },
  database: { pool },
});
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `claimKey` | `string` | `'tenantId'` | Dot-path to the claim containing the tenant ID |
| `jwtSecret` | `string \| Buffer` | — | Secret for token verification. Omit to skip verification. |

::: warning
If you omit `jwtSecret`, the token is decoded but **not verified**. Only do this if an upstream guard (e.g., Passport) already verifies the token.
:::

### Nested Claims

Use dot notation to access nested claims:

```typescript
resolver: {
  type: 'jwt',
  claimKey: 'org.tenantId', // reads token.org.tenantId
}
```

## Subdomain Resolver

Extracts the tenant ID from the request hostname.

```typescript
TenantModule.forRoot({
  resolver: { type: 'subdomain', position: 0 },
  database: { pool },
});
// acme.example.com → tenant ID = 'acme'
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `position` | `number` | `0` | Zero-based subdomain segment index (0 = leftmost) |

### Examples

| Hostname | Position | Tenant ID |
|----------|----------|-----------|
| `acme.example.com` | `0` | `acme` |
| `us.acme.example.com` | `0` | `us` |
| `us.acme.example.com` | `1` | `acme` |

## Custom Resolver — Function

Provide a plain function for simple custom logic:

```typescript
TenantModule.forRoot({
  resolver: {
    type: 'custom',
    resolver: (req) => req.headers['x-api-key'] as string | null,
  },
  database: { pool },
});
```

The function signature:

```typescript
type TenantResolverFn = (
  request: TenantRequest,
) => string | null | Promise<string | null>;
```

Return `null` to indicate no tenant was found.

## Custom Resolver — Class

Implement the `TenantResolver` interface for full dependency injection support:

```typescript
import { Injectable } from '@nestjs/common';
import { TenantResolver, TenantRequest } from '@juanomorello/nest-tenant';

@Injectable()
class DatabaseResolver implements TenantResolver {
  constructor(private readonly tenantRepo: TenantRepository) {}

  async resolve(request: TenantRequest): Promise<string | null> {
    const apiKey = request.headers['x-api-key'] as string;
    if (!apiKey) return null;
    const tenant = await this.tenantRepo.findByApiKey(apiKey);
    return tenant?.id ?? null;
  }
}

// Register in module config:
TenantModule.forRoot({
  resolver: { type: 'custom', resolver: DatabaseResolver },
  database: { pool },
});
```

::: tip
Class-based resolvers are instantiated by NestJS DI, so you can inject any provider — database repositories, config services, cache clients, etc.
:::

## How Resolution Works

1. The `TenantContextMiddleware` runs on every request
2. It calls the configured resolver to extract the tenant ID
3. If a tenant ID is found, it's stored in `AsyncLocalStorage` via `TenantStore`
4. The `TenantGuard` then checks if a tenant context is required
5. Downstream services access the tenant via `TenantContext`

If the resolver returns `null`, the request proceeds without a tenant context. The guard then decides whether to allow or reject the request based on `@PublicRoute()` and `onMissingTenant` configuration.

