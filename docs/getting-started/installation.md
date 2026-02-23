# Installation

## Install the Package

::: code-group

```bash [npm]
npm install @juanomorello/nest-tenant
```

```bash [yarn]
yarn add @juanomorello/nest-tenant
```

```bash [pnpm]
pnpm add @juanomorello/nest-tenant
```

:::

## Peer Dependencies

Ensure the following peer dependencies are installed in your project:

::: code-group

```bash [npm]
npm install @nestjs/common @nestjs/core pg reflect-metadata rxjs
```

```bash [yarn]
yarn add @nestjs/common @nestjs/core pg reflect-metadata rxjs
```

```bash [pnpm]
pnpm add @nestjs/common @nestjs/core pg reflect-metadata rxjs
```

:::

### Optional Dependencies

If using the **JWT resolver**, also install:

```bash
npm install jsonwebtoken
```

If using an **ORM adapter**, install the corresponding package:

| Adapter | Import Path | Peer Dependency |
|---------|-------------|-----------------|
| TypeORM | `@juanomorello/nest-tenant/typeorm` | `typeorm` |
| Prisma | `@juanomorello/nest-tenant/prisma` | `@prisma/client` |
| Drizzle | `@juanomorello/nest-tenant/drizzle` | `drizzle-orm` |

## PostgreSQL Setup

Before using the library, ensure your PostgreSQL database has the session variable registered:

```sql
-- Register the custom session variable (run once per database)
ALTER DATABASE your_database SET app.current_tenant = '';
```

Then create RLS policies on your tables:

```sql
-- Enable RLS on a table
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;

-- Create a policy that filters by the session variable
CREATE POLICY tenant_isolation ON orders
  USING (tenant_id = current_setting('app.current_tenant'))
  WITH CHECK (tenant_id = current_setting('app.current_tenant'));
```

::: tip
Use the [CLI tool](/guides/cli) or [PolicyBuilder](/api/tenant-module#policybuilder) to generate these SQL statements automatically.
:::

## Quick Setup with CLI

The fastest way to get started is with the interactive CLI wizard:

```bash
npx nest-tenant init
```

This generates:
- `tenant.config.ts` — module configuration
- `migrations/<timestamp>_setup_rls.sql` — RLS setup migration
- ORM adapter setup file (if selected)
- `.env.example` update with `DATABASE_URL`

## Next Steps

- [Quick Start →](/getting-started/quick-start) — Get a working tenant-isolated query in 5 minutes
- [Configuration →](/getting-started/configuration) — Full configuration reference

