# CLI

The `nest-tenant` CLI provides commands for project setup, migration generation, and RLS policy generation.

## Installation

The CLI is included with the package and available via `npx`:

```bash
npx nest-tenant --help
```

Or if installed globally:

```bash
nest-tenant --help
```

## Commands

### `nest-tenant init`

Interactive wizard to set up multi-tenant configuration in your NestJS project.

```bash
npx nest-tenant init
```

The wizard prompts for:

| Prompt | Options | Default |
|--------|---------|---------|
| Resolver type | Header, JWT, Subdomain, Custom | Header |
| ORM adapter | None (raw pg), TypeORM, Prisma, Drizzle | None |
| Session variable | Any `namespace.name` string | `app.current_tenant` |
| Isolation strategy | RLS, Schema-per-Tenant | RLS |

**Generated files:**

- `tenant.config.ts` — Module configuration file
- `migrations/<timestamp>_setup_rls.sql` — RLS setup migration
- ORM adapter setup file (if an adapter was selected)
- `.env.example` — Updated with `DATABASE_URL` (if not already present)

### `nest-tenant migration:create`

Generate a timestamped SQL migration file with an RLS policy template.

```bash
npx nest-tenant migration:create <name>
```

**Example:**

```bash
npx nest-tenant migration:create add-orders-rls
# ✅ Migration created: migrations/20260222120000_add-orders-rls.sql
```

The generated file contains a template with comments guiding you through creating RLS policies.

### `nest-tenant policy:generate`

Generate RLS policies from a YAML or JSON configuration file using the PolicyBuilder.

```bash
npx nest-tenant policy:generate -c <config-file>
```

**Example:**

```bash
npx nest-tenant policy:generate -c tenant-policies.yml
```

#### Config File Format (YAML)

```yaml
sessionVariable: app.current_tenant
tables:
  - name: orders
    tenantColumn: tenant_id
    role: app_user
  - name: products
    tenantColumn: tenant_id
    allowGlobalRows: true
  - name: invoices
    tenantColumn: tenant_id
```

#### Config File Format (JSON)

```json
{
  "sessionVariable": "app.current_tenant",
  "tables": [
    {
      "name": "orders",
      "tenantColumn": "tenant_id",
      "role": "app_user"
    }
  ]
}
```

#### Config Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `sessionVariable` | `string` | Yes | PostgreSQL session variable name |
| `tables` | `array` | Yes | Array of table configurations |
| `tables[].name` | `string` | Yes | Table name |
| `tables[].tenantColumn` | `string` | Yes | Column containing the tenant ID |
| `tables[].role` | `string` | No | PostgreSQL role the policy applies to |
| `tables[].allowGlobalRows` | `boolean` | No | Allow rows with NULL tenant column |

The command generates a timestamped SQL migration file in the `migrations/` directory containing all the `ALTER TABLE`, `ENABLE ROW LEVEL SECURITY`, and `CREATE POLICY` statements.

## PolicyBuilder (Programmatic API)

For programmatic policy generation, use the `PolicyBuilder` directly:

```typescript
import { PolicyBuilder } from '@juanomorello/nest-tenant/policy-builder';

const sql = PolicyBuilder
  .sessionVariable('app.current_tenant')
  .table('orders')
    .tenantColumn('tenant_id')
    .forRole('app_user')
    .build()
  .table('products')
    .tenantColumn('tenant_id')
    .allowGlobalRows()
    .build()
  .toSQL();

// sql is an array of SQL statements
console.log(sql.join('\n\n'));
```

### Writing to a Migration File

```typescript
PolicyBuilder
  .sessionVariable('app.current_tenant')
  .table('orders')
    .tenantColumn('tenant_id')
    .build()
  .toMigration('migrations/001_rls_policies.sql');
```

See the [API Reference](/api/tenant-module#policybuilder) for the full PolicyBuilder API.

