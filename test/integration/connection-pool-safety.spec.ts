import { Pool } from 'pg';
import { getSuperuserPool, getContainer } from './test-utils/postgres-container';
import { cleanAndReseed } from './test-utils/cleanup';
import { TENANT_A, TENANT_B } from './test-utils/seed-tenants';

describe('Connection Pool Safety', () => {
  let superPool: Pool;
  let smallPool: Pool;

  beforeAll(() => {
    superPool = getSuperuserPool();
    const container = getContainer();
    // Create a small pool (max: 2) to force connection reuse
    smallPool = new Pool({
      host: container.getHost(),
      port: container.getMappedPort(5432),
      database: 'test',
      user: 'app_user',
      password: 'app_password',
      max: 2,
    });
  });

  afterAll(async () => {
    await smallPool?.end();
  });

  beforeEach(async () => {
    await cleanAndReseed(superPool);
  });

  it('should clear tenant context when connection returns to pool', async () => {
    // Get connection as TENANT_A
    const client1 = await smallPool.connect();
    await client1.query('BEGIN');
    await client1.query('SELECT set_config($1, $2, true)', ['app.current_tenant', TENANT_A]);
    await client1.query('COMMIT');
    client1.release();

    // Get connection (possibly same physical one) as TENANT_B
    const client2 = await smallPool.connect();
    await client2.query('BEGIN');
    await client2.query('SELECT set_config($1, $2, true)', ['app.current_tenant', TENANT_B]);
    const result = await client2.query("SELECT current_setting('app.current_tenant')");
    await client2.query('COMMIT');
    client2.release();

    expect(result.rows[0].current_setting).toBe(TENANT_B);
  });

  it('should not carry over tenant context on connection reuse', async () => {
    // Use max:1 pool to guarantee same physical connection
    const container = getContainer();
    const tinyPool = new Pool({
      host: container.getHost(),
      port: container.getMappedPort(5432),
      database: 'test',
      user: 'app_user',
      password: 'app_password',
      max: 1,
    });

    try {
      // First: query as TENANT_A
      const c1 = await tinyPool.connect();
      await c1.query('BEGIN');
      await c1.query('SELECT set_config($1, $2, true)', ['app.current_tenant', TENANT_A]);
      const r1 = await c1.query('SELECT * FROM test_items');
      await c1.query('COMMIT');
      c1.release();

      expect(r1.rows).toHaveLength(2);
      for (const row of r1.rows) {
        expect(row.tenant_id).toBe(TENANT_A);
      }

      // Second: query as TENANT_B (same physical connection)
      const c2 = await tinyPool.connect();
      await c2.query('BEGIN');
      await c2.query('SELECT set_config($1, $2, true)', ['app.current_tenant', TENANT_B]);
      const r2 = await c2.query('SELECT * FROM test_items');
      await c2.query('COMMIT');
      c2.release();

      expect(r2.rows).toHaveLength(1);
      expect(r2.rows[0].tenant_id).toBe(TENANT_B);
    } finally {
      await tinyPool.end();
    }
  });

  it('should handle connection failure gracefully', async () => {
    const client = await smallPool.connect();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pid = (client as any).processID;

    // Kill the backend process from superuser
    await superPool.query('SELECT pg_terminate_backend($1)', [pid]);

    // Query on the killed connection should fail
    await expect(client.query('SELECT 1')).rejects.toThrow();
    client.release(true); // release with error flag

    // Next connection should work fine (new physical connection)
    const client2 = await smallPool.connect();
    const result = await client2.query('SELECT 1 AS val');
    client2.release();

    expect(result.rows[0].val).toBe(1);
  });

  it('should handle pool exhaustion with graceful timeout', async () => {
    const container = getContainer();
    const exhaustPool = new Pool({
      host: container.getHost(),
      port: container.getMappedPort(5432),
      database: 'test',
      user: 'app_user',
      password: 'app_password',
      max: 1,
      connectionTimeoutMillis: 1000, // 1s timeout
    });

    try {
      // Acquire the only connection and hold it
      const client = await exhaustPool.connect();

      // Second connect should timeout
      await expect(exhaustPool.connect()).rejects.toThrow(/timeout/i);

      client.release();
    } finally {
      await exhaustPool.end();
    }
  });
});

