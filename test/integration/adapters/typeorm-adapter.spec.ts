import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import { TenantModule } from '../../../src';
import { TenantTypeOrmAdapter } from '../../../src/adapters/typeorm/tenant-typeorm.adapter';
import { TenantContext } from '../../../src/context/tenant-context.service';
import { TenantStore } from '../../../src/context/tenant-store';
import { getAppUserPool, getSuperuserPool } from '../test-utils/postgres-container';
import { cleanAndReseed } from '../test-utils/cleanup';
import { TENANT_A, TENANT_B, TENANT_C } from '../test-utils/seed-tenants';

/**
 * Integration tests for the TypeORM adapter (TenantTypeOrmAdapter).
 *
 * The TypeORM adapter wraps TenantContext.withConnection() and provides
 * a TenantQueryRunner interface. Since it doesn't import from 'typeorm'
 * directly, we can test it without installing TypeORM as a dependency.
 *
 * We bypass the TenantTypeOrmModule (which checks for the typeorm peer dep)
 * and construct the adapter directly with a real TenantContext.
 */
describe('TypeORM Adapter Integration', () => {
  let adapter: TenantTypeOrmAdapter;
  let tenantStore: TenantStore;
  let appPool: Pool;
  let superPool: Pool;

  beforeAll(async () => {
    appPool = getAppUserPool();
    superPool = getSuperuserPool();

    const moduleRef = await Test.createTestingModule({
      imports: [
        TenantModule.forRoot({
          resolver: { type: 'header' },
          database: {
            pool: appPool,
            sessionVariable: 'app.current_tenant',
          },
        }),
      ],
    }).compile();

    const tenantContext = moduleRef.get(TenantContext);
    tenantStore = moduleRef.get(TenantStore, { strict: false });
    adapter = new TenantTypeOrmAdapter(tenantContext);
  });

  beforeEach(async () => {
    await cleanAndReseed(superPool);
  });

  /**
   * Helper: run a callback within a tenant context (simulates middleware).
   */
  function withTenantContext<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
    return tenantStore.run(
      { tenantId, bypassRLS: false, requestId: `test-${Date.now()}` },
      fn,
    );
  }

  it('should return only tenant A data via withClient()', async () => {
    const rows = await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (runner) => {
        const result = await runner.query('SELECT * FROM test_items');
        return result as { rows: Array<{ tenant_id: string; name: string }> };
      }),
    );

    // TenantQueryRunner.query() returns the raw pg QueryResult
    const items = (rows as unknown as { rows: Array<{ tenant_id: string }> }).rows;
    expect(items.length).toBe(2);
    for (const item of items) {
      expect(item.tenant_id).toBe(TENANT_A);
    }
  });

  it('should return only tenant B data via withClient()', async () => {
    const rows = await withTenantContext(TENANT_B, () =>
      adapter.withClient(async (runner) => {
        return runner.query('SELECT * FROM test_items');
      }),
    );

    const items = (rows as unknown as { rows: Array<{ tenant_id: string }> }).rows;
    expect(items.length).toBe(1);
    expect(items[0].tenant_id).toBe(TENANT_B);
  });

  it('should isolate tenant A from tenant B data', async () => {
    const rows = await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (runner) => {
        return runner.query("SELECT * FROM test_items WHERE name = 'Item B1'");
      }),
    );

    const items = (rows as unknown as { rows: unknown[] }).rows;
    expect(items).toHaveLength(0);
  });

  it('should handle INSERT with correct tenant_id', async () => {
    await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (runner) => {
        await runner.query(
          'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
          [TENANT_A, 'New Item A'],
        );
      }),
    );

    // Verify via superuser
    const result = await superPool.query(
      "SELECT * FROM test_items WHERE name = 'New Item A'",
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].tenant_id).toBe(TENANT_A);
  });

  it('should reject INSERT with wrong tenant_id (RLS violation)', async () => {
    await expect(
      withTenantContext(TENANT_A, () =>
        adapter.withClient(async (runner) => {
          await runner.query(
            'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
            [TENANT_B, 'hacked'],
          );
        }),
      ),
    ).rejects.toThrow();
  });

  it('should rollback on error and not leak data', async () => {
    try {
      await withTenantContext(TENANT_A, () =>
        adapter.withClient(async (runner) => {
          await runner.query(
            'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
            [TENANT_A, 'should-rollback'],
          );
          throw new Error('Intentional error');
        }),
      );
    } catch {
      // Expected
    }

    // Verify the insert was rolled back
    const result = await superPool.query(
      "SELECT * FROM test_items WHERE name = 'should-rollback'",
    );
    expect(result.rows).toHaveLength(0);
  });

  it('should return tenant C data (3 items)', async () => {
    const rows = await withTenantContext(TENANT_C, () =>
      adapter.withClient(async (runner) => {
        return runner.query('SELECT * FROM test_items');
      }),
    );

    const items = (rows as unknown as { rows: Array<{ tenant_id: string }> }).rows;
    expect(items.length).toBe(3);
    for (const item of items) {
      expect(item.tenant_id).toBe(TENANT_C);
    }
  });
});

