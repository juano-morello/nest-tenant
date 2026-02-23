# TypeORM Adapter

The TypeORM adapter provides a `TenantQueryRunner` — a lightweight query interface backed by a tenant-scoped connection.

## Installation

```bash
npm install typeorm
```

## Setup

Import `TenantTypeOrmModule` alongside `TenantModule`:

```typescript
import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { TenantModule } from '@juanomorello/nest-tenant';
import { TenantTypeOrmModule } from '@juanomorello/nest-tenant/typeorm';

@Module({
  imports: [
    TenantModule.forRoot({
      resolver: { type: 'header' },
      database: { pool: new Pool({ connectionString: process.env.DATABASE_URL }) },
    }),
    TenantTypeOrmModule.forRoot(),
  ],
})
export class AppModule {}
```

## Usage

Inject `TenantTypeOrmAdapter` and use `withClient()`:

```typescript
import { Injectable } from '@nestjs/common';
import { TenantTypeOrmAdapter } from '@juanomorello/nest-tenant/typeorm';

@Injectable()
export class UserService {
  constructor(private readonly adapter: TenantTypeOrmAdapter) {}

  async findAll(): Promise<User[]> {
    return this.adapter.withClient(async (runner) => {
      const result = await runner.query('SELECT * FROM users');
      return result as User[];
    });
  }

  async create(name: string, email: string): Promise<void> {
    await this.adapter.withClient(async (runner) => {
      await runner.query(
        'INSERT INTO users (name, email) VALUES ($1, $2)',
        [name, email],
      );
    });
  }
}
```

## `TenantQueryRunner` Interface

The client passed to `withClient()` callbacks:

```typescript
interface TenantQueryRunner {
  query(query: string, parameters?: unknown[]): Promise<unknown>;
}
```

| Method | Description |
|--------|-------------|
| `query(sql, params?)` | Execute a raw SQL query with optional parameters. RLS is already active. |

## How It Works

1. `withClient()` calls `TenantContext.withConnection()` internally
2. The connection already has `BEGIN` and `SET LOCAL` applied
3. The raw `PoolClient` is wrapped in a `TenantQueryRunner`
4. Your callback receives the runner
5. On success, the transaction is committed; on error, it's rolled back
6. The connection is returned to the pool

## Exports

```typescript
import {
  TenantTypeOrmAdapter,
  TenantTypeOrmModule,
  TenantQueryRunner,
  TenantTypeOrmOptions,
  TenantTypeOrmAsyncOptions,
  TenantTypeOrmOptionsFactory,
  TenantOrmAdapter,
} from '@juanomorello/nest-tenant/typeorm';
```

::: tip
The TypeORM adapter uses raw SQL queries rather than TypeORM's `QueryRunner` because TypeORM's runner is tightly coupled to `DataSource` internals. This approach gives you RLS isolation with TypeORM's module system.
:::

