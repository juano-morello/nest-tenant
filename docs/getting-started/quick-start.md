# Quick Start

Get from zero to a working tenant-isolated query in under 5 minutes.

## 1. Import TenantModule

```typescript
import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { TenantModule } from '@juanomorello/nest-tenant';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

@Module({
  imports: [
    TenantModule.forRoot({
      resolver: { type: 'header', headerName: 'x-tenant-id' },
      database: { pool },
    }),
  ],
})
export class AppModule {}
```

This registers:
- A **middleware** that extracts the tenant ID from the `x-tenant-id` header
- A **global guard** that rejects requests without a tenant ID (unless marked `@PublicRoute()`)
- The **TenantContext** service for tenant-scoped database operations

## 2. Use TenantContext in a Service

```typescript
import { Injectable } from '@nestjs/common';
import { TenantContext } from '@juanomorello/nest-tenant';

@Injectable()
export class OrderService {
  constructor(private readonly tenant: TenantContext) {}

  async getOrders() {
    return this.tenant.withConnection(async (conn) => {
      const result = await conn.query('SELECT * FROM orders');
      return result.rows; // automatically filtered by RLS
    });
  }

  async createOrder(data: { product: string; amount: number }) {
    return this.tenant.withTransaction(async (conn) => {
      const result = await conn.query(
        'INSERT INTO orders (tenant_id, product, amount) VALUES ($1, $2, $3) RETURNING *',
        [this.tenant.getId(), data.product, data.amount],
      );
      return result.rows[0];
    });
  }
}
```

## 3. Create a Controller

```typescript
import { Controller, Get, Post, Body } from '@nestjs/common';
import { CurrentTenant } from '@juanomorello/nest-tenant';
import { OrderService } from './order.service';

@Controller('orders')
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  @Get()
  async list() {
    return this.orderService.getOrders();
  }

  @Post()
  async create(@Body() data: { product: string; amount: number }) {
    return this.orderService.createOrder(data);
  }
}
```

## 4. Test It

```bash
# Request with tenant header — returns only tenant_a's orders
curl -H "x-tenant-id: tenant_a" http://localhost:3000/orders

# Request without tenant header — rejected by TenantGuard (403)
curl http://localhost:3000/orders
```

## What Happens Under the Hood

1. **Middleware** extracts `tenant_a` from the `x-tenant-id` header
2. **TenantGuard** verifies a tenant ID was resolved
3. **TenantContext.withConnection()** acquires a `pg.PoolClient`, runs `BEGIN`, then executes:
   ```sql
   SELECT set_config('app.current_tenant', 'tenant_a', true)
   ```
4. Your query runs — PostgreSQL RLS policies filter rows automatically
5. Connection is committed and returned to the pool

## Next Steps

- [Configuration →](/getting-started/configuration) — Customize guard behavior, session variables, and more
- [Resolvers →](/guides/resolvers) — Use JWT, subdomain, or custom resolvers
- [ORM Adapters →](/guides/orm-adapters/) — Integrate with TypeORM, Prisma, or Drizzle

