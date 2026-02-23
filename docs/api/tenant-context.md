# TenantContext

The `TenantContext` service is the primary injectable facade for all tenant-related operations. It is the single entry-point consumers use.

## Import

```typescript
import { TenantContext } from '@juanomorello/nest-tenant';
```

## Injection

```typescript
@Injectable()
class MyService {
  constructor(private readonly tenant: TenantContext) {}
}
```

## Methods

### `getId(): string`

Get the current tenant ID.

- **Returns:** `string` — The current tenant ID
- **Throws:** `TenantNotFoundError` if no tenant context is active or tenant ID is null

```typescript
const tenantId = this.tenant.getId();
```

### `getIdOrNull(): string | null`

Get the current tenant ID, or `null` if not available. Does **not** throw.

- **Returns:** `string | null`

```typescript
const tenantId = this.tenant.getIdOrNull();
if (tenantId) {
  // tenant-specific logic
}
```

### `hasTenant(): boolean`

Check whether a tenant context is active with a non-null tenant ID.

- **Returns:** `boolean`

```typescript
if (this.tenant.hasTenant()) {
  // safe to call getId()
}
```

### `getConnection(): Promise<TenantScopedConnection>`

Acquire a tenant-scoped database connection with RLS active. The connection has already executed `BEGIN` and `SET LOCAL`.

- **Returns:** `Promise<TenantScopedConnection>`
- **Throws:** `TenantNotFoundError` if no tenant context

::: warning
Caller is responsible for calling `release()` when done. Prefer `withConnection()` to avoid connection leaks.
:::

```typescript
const conn = await this.tenant.getConnection();
try {
  const result = await conn.query('SELECT * FROM orders');
  return result.rows;
} finally {
  await conn.release();
}
```

### `withConnection<T>(callback): Promise<T>`

Execute a callback with an auto-managed tenant-scoped connection. Handles `BEGIN`/`COMMIT`/`ROLLBACK` lifecycle automatically.

- **Returns:** `Promise<T>` — The callback's return value

```typescript
const orders = await this.tenant.withConnection(async (conn) => {
  const result = await conn.query('SELECT * FROM orders');
  return result.rows;
});
```

### `withTransaction<T>(callback): Promise<T>`

Execute a callback within a transaction.

- **Outside `withConnection()`:** Behaves identically to `withConnection()` (acquires a new connection, `BEGIN`/`COMMIT`/`ROLLBACK`).
- **Inside `withConnection()` (nested):** Uses `SAVEPOINT`/`RELEASE SAVEPOINT`/`ROLLBACK TO SAVEPOINT` on the existing connection.

```typescript
// Top-level transaction
await this.tenant.withTransaction(async (conn) => {
  await conn.query('INSERT INTO orders ...');

  // Nested — uses SAVEPOINT
  await this.tenant.withTransaction(async (innerConn) => {
    await innerConn.query('INSERT INTO order_items ...');
  });
});
```

### `withBypassConnection<T>(callback): Promise<T>`

Execute a callback with a bypass connection that is automatically released. Requires `@BypassRLS()` decorator on the controller method.

- **Returns:** `Promise<T>` — The callback's return value

```typescript
@BypassRLS()
async adminQuery() {
  return this.tenant.withBypassConnection(async (client) => {
    return client.query('SELECT * FROM orders'); // no RLS filtering
  });
}
```

### `getBypassConnection(): Promise<PoolClient>` <Badge type="warning" text="deprecated" />

Acquire a raw connection without RLS. Use `withBypassConnection()` instead.

## `TenantScopedConnection`

Returned by `getConnection()` and passed to `withConnection()` / `withTransaction()` callbacks.

| Member | Type | Description |
|--------|------|-------------|
| `query(text, values?)` | `Promise<QueryResult<T>>` | Execute a parameterized SQL query |
| `release()` | `Promise<void>` | Commit the transaction and return connection to pool (idempotent) |
| `rollback()` | `Promise<void>` | Rollback the transaction and return connection to pool |
| `client` | `PoolClient` | Underlying `pg.PoolClient` (advanced use only) |
| `tenantId` | `string` | The tenant ID this connection is scoped to |

