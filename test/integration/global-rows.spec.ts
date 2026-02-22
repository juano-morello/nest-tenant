import { Pool } from 'pg';
import { getAppUserPool, getSuperuserPool } from './test-utils/postgres-container';
import { cleanAndReseed } from './test-utils/cleanup';
import { TENANT_A, TENANT_C } from './test-utils/seed-tenants';

describe('Global Rows', () => {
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
  async function queryConfigAsTenant(tenantId: string): Promise<any[]> {
    const client = await appPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant', tenantId]);
      const result = await client.query('SELECT * FROM test_config');
      await client.query('COMMIT');
      return result.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  it('should return tenant-specific AND global rows', async () => {
    const rows = await queryConfigAsTenant(TENANT_A);
    // TENANT_A has 1 specific config (theme: dark) + 2 global configs
    expect(rows).toHaveLength(3);

    const tenantRows = rows.filter((r) => r.tenant_id === TENANT_A);
    const globalRows = rows.filter((r) => r.tenant_id === null);

    expect(tenantRows).toHaveLength(1);
    expect(tenantRows[0].key).toBe('theme');
    expect(tenantRows[0].value).toBe('dark');

    expect(globalRows).toHaveLength(2);
    const globalKeys = globalRows.map((r) => r.key).sort();
    expect(globalKeys).toEqual(['app_version', 'maintenance']);
  });

  it('should return only global rows for tenant with no specific config', async () => {
    const rows = await queryConfigAsTenant(TENANT_C);
    // TENANT_C has no config rows, only 2 global configs
    expect(rows).toHaveLength(2);

    for (const row of rows) {
      expect(row.tenant_id).toBeNull();
    }
    const keys = rows.map((r) => r.key).sort();
    expect(keys).toEqual(['app_version', 'maintenance']);
  });
});

