# Drizzle Adapter

The Drizzle adapter creates a tenant-scoped Drizzle database instance for each `withClient()` call, wrapping the raw `PoolClient` with Drizzle's query builder.

## Installation

```bash
npm install drizzle-orm
```

## Setup

Import `TenantDrizzleModule` alongside `TenantModule`:

```typescript
import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { TenantModule } from '@juanomorello/nest-tenant';
import { TenantDrizzleModule } from '@juanomorello/nest-tenant/drizzle';
import * as schema from './db/schema';

@Module({
  imports: [
    TenantModule.forRoot({
      resolver: { type: 'header' },
      database: { pool: new Pool({ connectionString: process.env.DATABASE_URL }) },
    }),
    TenantDrizzleModule.forRoot({
      drizzleFn: drizzle,
      schema,
    }),
  ],
})
export class AppModule {}
```

## Usage

Inject `TenantDrizzleAdapter` and use `withClient()`:

```typescript
import { Injectable } from '@nestjs/common';
import { TenantDrizzleAdapter } from '@juanomorello/nest-tenant/drizzle';
import { users } from './db/schema';

@Injectable()
export class UserService {
  constructor(private readonly adapter: TenantDrizzleAdapter) {}

  async findAll() {
    return this.adapter.withClient(async (db) => {
      return db.select().from(users);
    });
  }

  async create(name: string, email: string) {
    return this.adapter.withClient(async (db) => {
      return db.insert(users).values({ name, email }).returning();
    });
  }
}
```

## `TenantDrizzleClient` Interface

The client passed to `withClient()` callbacks:

```typescript
interface TenantDrizzleClient {
  execute: (query: unknown) => Promise<unknown>;
  [key: string]: unknown; // Drizzle query builder access
}
```

You can use all Drizzle query builder methods (`select()`, `insert()`, `update()`, `delete()`) on the client.

## Configuration Options

```typescript
interface TenantDrizzleAdapterOptions {
  /** The drizzle() factory function from drizzle-orm/node-postgres */
  drizzleFn: DrizzleFactory;
  /** Optional Drizzle schema for typed queries */
  schema?: Record<string, unknown>;
}
```

## How It Works

1. `withClient()` calls `TenantContext.withConnection()` internally
2. The connection already has `BEGIN` and `SET LOCAL` applied
3. A new Drizzle instance is created wrapping the raw `PoolClient`
4. If a schema was provided, it's passed to the Drizzle factory
5. Your callback receives the Drizzle `db` instance
6. On completion, the connection is released automatically

## Exports

```typescript
import {
  TenantDrizzleAdapter,
  TenantDrizzleModule,
  TenantDrizzleClient,
  TenantDrizzleOptions,
  TenantDrizzleAsyncOptions,
  TenantDrizzleOptionsFactory,
  TenantOrmAdapter,
} from '@juanomorello/nest-tenant/drizzle';
```

::: tip
The Drizzle adapter creates a new Drizzle instance per `withClient()` call. This is lightweight since Drizzle instances are thin wrappers around the underlying connection.
:::

