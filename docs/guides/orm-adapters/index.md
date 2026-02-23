# ORM Adapters

`@juanomorello/nest-tenant` provides first-class ORM adapter modules for TypeORM, Prisma, and Drizzle. Each adapter wraps `TenantContext` to provide a familiar ORM-specific API with automatic tenant scoping.

## Available Adapters

| Adapter | Import Path | Client Type | Peer Dependency |
|---------|-------------|-------------|-----------------|
| [TypeORM](/guides/orm-adapters/typeorm) | `@juanomorello/nest-tenant/typeorm` | `TenantQueryRunner` | `typeorm` |
| [Prisma](/guides/orm-adapters/prisma) | `@juanomorello/nest-tenant/prisma` | `TenantPrismaClient` | `@prisma/client` |
| [Drizzle](/guides/orm-adapters/drizzle) | `@juanomorello/nest-tenant/drizzle` | `TenantDrizzleClient` | `drizzle-orm` |

## Common Pattern: `withClient()`

All adapters share the same `withClient()` pattern from the `TenantOrmAdapter` interface:

```typescript
interface TenantOrmAdapter<TClient> {
  withClient<T>(callback: (client: TClient) => Promise<T>): Promise<T>;
}
```

This pattern:
1. Acquires a tenant-scoped database connection
2. Applies tenant isolation (SET LOCAL or equivalent)
3. Passes the ORM-specific client to your callback
4. Automatically releases the connection when done
5. Handles errors and rollback

## When to Use an Adapter

**Use an adapter when:**
- You're already using TypeORM, Prisma, or Drizzle in your project
- You want type-safe queries with your ORM's query builder
- You want a familiar API instead of raw `pg` queries

**Use raw `TenantContext` when:**
- You prefer raw SQL queries
- You don't use an ORM
- You need maximum control over the connection lifecycle

## Without an Adapter

You can always use `TenantContext` directly without any adapter:

```typescript
@Injectable()
class OrderService {
  constructor(private readonly tenant: TenantContext) {}

  async getOrders() {
    return this.tenant.withConnection(async (conn) => {
      const result = await conn.query('SELECT * FROM orders');
      return result.rows;
    });
  }
}
```

## Adapter Architecture

Each adapter module:
- Registers the adapter as a NestJS provider
- Depends on `TenantModule` being imported in the same module
- Uses `TenantContext` internally for connection management
- Implements `OnModuleDestroy` for graceful shutdown (no-op since `TenantAwarePool` owns the pool)

