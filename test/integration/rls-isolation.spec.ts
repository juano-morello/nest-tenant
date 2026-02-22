import { Pool } from 'pg';
import { getAppUserPool, getSuperuserPool } from './test-utils/postgres-container';
import { cleanAndReseed } from './test-utils/cleanup';
import { TENANT_A, TENANT_B } from './test-utils/seed-tenants';

describe('RLS Isolation', () => {
  let appPool: Pool;
  let superPool: Pool;

  beforeAll(() => {
    appPool = getAppUserPool();
    superPool = getSuperuserPool();
  });

  beforeEach(async () => {
    await cleanAndReseed(superPool);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function queryAsTenant(tenantId: string, sql: string, params?: any[]): Promise<any[]> {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant', tenantId]);
      const result = await client.query(sql, params);
      await client.query('COMMIT');
      return result.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function execAsTenant(tenantId: string, sql: string, params?: any[]): Promise<number> {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant', tenantId]);
      const result = await client.query(sql, params);
      await client.query('COMMIT');
      return result.rowCount ?? 0;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  it('should only return rows belonging to tenant A', async () => {
    const rows = await queryAsTenant(TENANT_A, 'SELECT * FROM test_items');
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.tenant_id).toBe(TENANT_A);
    }
  });

  it('should only return rows belonging to tenant B', async () => {
    const rows = await queryAsTenant(TENANT_B, 'SELECT * FROM test_items');
    expect(rows).toHaveLength(1);
    expect(rows[0].tenant_id).toBe(TENANT_B);
  });

  it('should prevent tenant A from reading tenant B rows', async () => {
    const rows = await queryAsTenant(
      TENANT_A,
      "SELECT * FROM test_items WHERE name = 'Item B1'",
    );
    expect(rows).toHaveLength(0);
  });

  it('should prevent INSERT with wrong tenant_id', async () => {
    await expect(
      execAsTenant(
        TENANT_A,
        'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
        [TENANT_B, 'hacked'],
      ),
    ).rejects.toThrow();
  });

  it('should prevent UPDATE of another tenant\'s rows', async () => {
    const affected = await execAsTenant(
      TENANT_A,
      'UPDATE test_items SET name = $1 WHERE tenant_id = $2::uuid',
      ['hacked', TENANT_B],
    );
    expect(affected).toBe(0);
  });

  it('should prevent DELETE of another tenant\'s rows', async () => {
    const affected = await execAsTenant(
      TENANT_A,
      'DELETE FROM test_items WHERE tenant_id = $1::uuid',
      [TENANT_B],
    );
    expect(affected).toBe(0);
  });
});

