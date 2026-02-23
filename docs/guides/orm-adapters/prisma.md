# Prisma Adapter

The Prisma adapter uses Prisma's interactive transactions to apply tenant isolation. Each `withClient()` call opens a transaction, sets the tenant session variable, and passes the transaction client to your callback.

## Installation

```bash
npm install @prisma/client
npx prisma generate
```

## Setup

Import `TenantPrismaModule` alongside `TenantModule`:

```typescript
import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { PrismaClient } from '@prisma/client';
import { TenantModule } from '@juanomorello/nest-tenant';
import { TenantPrismaModule } from '@juanomorello/nest-tenant/prisma';

const prisma = new PrismaClient();

@Module({
  imports: [
    TenantModule.forRoot({
      resolver: { type: 'header' },
      database: { pool: new Pool({ connectionString: process.env.DATABASE_URL }) },
    }),
    TenantPrismaModule.forRoot({ client: prisma }),
  ],
})
export class AppModule {}
```

## Usage

Inject `TenantPrismaAdapter` and use `withClient()`:

```typescript
import { Injectable } from '@nestjs/common';
import { TenantPrismaAdapter } from '@juanomorello/nest-tenant/prisma';

@Injectable()
export class UserService {
  constructor(private readonly adapter: TenantPrismaAdapter) {}

  async findAll() {
    return this.adapter.withClient(async (prisma) => {
      return prisma.user.findMany();
    });
  }

  async create(name: string, email: string) {
    return this.adapter.withClient(async (prisma) => {
      return prisma.user.create({
        data: { name, email },
      });
    });
  }
}
```

## `TenantPrismaClient` Interface

The client passed to `withClient()` callbacks is a Prisma transaction client:

```typescript
interface TenantPrismaClient {
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<number>;
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
  $queryRaw<T = unknown>(query: TemplateStringsArray, ...values: unknown[]): Promise<T>;
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
  [key: string]: unknown; // Prisma model access (e.g., prisma.user)
}
```

## How It Works

1. `withClient()` calls `prisma.$transaction()` to start an interactive transaction
2. Inside the transaction, it executes:
   ```sql
   SELECT set_config('app.current_tenant', $1, true)
   ```
3. The transaction client (`tx`) is passed to your callback
4. All Prisma queries through `tx` are scoped to the tenant
5. On success, the transaction commits; on error, it rolls back

## Exports

```typescript
import {
  TenantPrismaAdapter,
  TenantPrismaModule,
  TenantPrismaClient,
  TenantPrismaOptions,
  TenantPrismaAsyncOptions,
  TenantPrismaOptionsFactory,
  TenantOrmAdapter,
} from '@juanomorello/nest-tenant/prisma';
```

::: tip
The Prisma adapter owns the transaction lifecycle but **not** the `PrismaClient` instance. You are responsible for calling `prisma.$disconnect()` during shutdown.
:::

