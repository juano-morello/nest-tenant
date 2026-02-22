import { Test } from '@nestjs/testing';
import { Pool, PoolClient } from 'pg';
import { TenantModule } from '../../../src';
import {
  TenantDrizzleAdapter,
  TenantDrizzleClient,
  DrizzleFactory,
  TENANT_DRIZZLE_OPTIONS,
  TenantDrizzleAdapterOptions,
} from '../../../src/adapters/drizzle/tenant-drizzle.adapter';
import { TenantStore } from '../../../src/context/tenant-store';
import { getAppUserPool, getSuperuserPool } from '../test-utils/postgres-container';
import { cleanAndReseed } from '../test-utils/cleanup';
import { TENANT_A, TENANT_B, TENANT_C } from '../test-utils/seed-tenants';

/**
 * Integration tests for the Drizzle adapter (TenantDrizzleAdapter).
 *
 * The Drizzle adapter wraps TenantContext.withConnection() and creates a
 * Drizzle instance via a factory function. Since we can't install drizzle-orm,
 * we provide a mock drizzleFn that returns a minimal TenantDrizzleClient
 * backed by the real PoolClient.
 *
 * This tests the adapter's core behavior: SET LOCAL is applied by
 * TenantContext.withConnection(), the drizzleFn receives the raw client,
 * and RLS isolation works through the Drizzle client.
 */

/**
 * Mock drizzle factory: wraps a raw PoolClient in a minimal TenantDrizzleClient.
 * The `execute` method delegates to the PoolClient's `query()`.
 */
const mockDrizzleFn: DrizzleFactory = (client: unknown, _config?: unknown): TenantDrizzleClient => {
  const pgClient = client as PoolClient;
  return {
    execute: async (query: unknown) => {
      const result = await pgClient.query(query as string);
      return result;
    },
    /**
     * Convenience method for tests: run a parameterized query.
     * Not part of the real Drizzle API, but useful for testing RLS.
     */
    query: async (sql: string, params?: unknown[]) => {
      const result = await pgClient.query(sql, params);
      return result;
    },
  };
};

describe('Drizzle Adapter Integration', () => {
  let adapter: TenantDrizzleAdapter;
  let tenantStore: TenantStore;
  let appPool: Pool;
  let superPool: Pool;

  beforeAll(async () => {
    appPool = getAppUserPool();
    superPool = getSuperuserPool();

    const adapterOptions: TenantDrizzleAdapterOptions = {
      drizzleFn: mockDrizzleFn,
    };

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
      providers: [
        {
          provide: TENANT_DRIZZLE_OPTIONS,
          useValue: adapterOptions,
        },
        TenantDrizzleAdapter,
      ],
    }).compile();

    adapter = moduleRef.get(TenantDrizzleAdapter);
    tenantStore = moduleRef.get(TenantStore, { strict: false });
  });

  beforeEach(async () => {
    await cleanAndReseed(superPool);
  });

  function withTenantContext<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
    return tenantStore.run(
      { tenantId, bypassRLS: false, requestId: `test-${Date.now()}` },
      fn,
    );
  }

  it('should return only tenant A data via withClient()', async () => {
    const result = await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (db) => {
        return db.execute('SELECT * FROM test_items');
      }),
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = (result as any).rows as Array<{ tenant_id: string }>;
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.tenant_id).toBe(TENANT_A);
    }
  });

  it('should return only tenant B data via withClient()', async () => {
    const result = await withTenantContext(TENANT_B, () =>
      adapter.withClient(async (db) => {
        return db.execute('SELECT * FROM test_items');
      }),
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = (result as any).rows as Array<{ tenant_id: string }>;
    expect(rows).toHaveLength(1);
    expect(rows[0].tenant_id).toBe(TENANT_B);
  });

  it('should isolate tenant A from tenant B data', async () => {
    const result = await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (db) => {
        return db.execute("SELECT * FROM test_items WHERE name = 'Item B1'");
      }),
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = (result as any).rows as unknown[];
    expect(rows).toHaveLength(0);
  });

  it('should handle INSERT with correct tenant_id', async () => {
    await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (db) => {
        // Use the custom query method on our mock client
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (db as any).query(
          'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
          [TENANT_A, 'Drizzle Item A'],
        );
      }),
    );

    const result = await superPool.query(
      "SELECT * FROM test_items WHERE name = 'Drizzle Item A'",
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].tenant_id).toBe(TENANT_A);
  });

  it('should reject INSERT with wrong tenant_id (RLS violation)', async () => {
    await expect(
      withTenantContext(TENANT_A, () =>
        adapter.withClient(async (db) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (db as any).query(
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
        adapter.withClient(async (db) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (db as any).query(
            'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
            [TENANT_A, 'should-rollback-drizzle'],
          );
          throw new Error('Intentional error');
        }),
      );
    } catch {
      // Expected
    }

    const result = await superPool.query(
      "SELECT * FROM test_items WHERE name = 'should-rollback-drizzle'",
    );
    expect(result.rows).toHaveLength(0);
  });

  it('should pass schema config to drizzleFn', async () => {
    const schemaCapture: unknown[] = [];
    const capturingDrizzleFn: DrizzleFactory = (client: unknown, config?: unknown) => {
      schemaCapture.push(config);
      return mockDrizzleFn(client, config);
    };

    const adapterOptions: TenantDrizzleAdapterOptions = {
      drizzleFn: capturingDrizzleFn,
      schema: { testTable: 'test_items' },
    };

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
      providers: [
        {
          provide: TENANT_DRIZZLE_OPTIONS,
          useValue: adapterOptions,
        },
        TenantDrizzleAdapter,
      ],
    }).compile();

    const schemaAdapter = moduleRef.get(TenantDrizzleAdapter);
    const localStore = moduleRef.get(TenantStore, { strict: false });

    await localStore.run(
      { tenantId: TENANT_A, bypassRLS: false, requestId: `test-schema-${Date.now()}` },
      () =>
        schemaAdapter.withClient(async (db) => {
          return db.execute('SELECT 1');
        }),
    );

    expect(schemaCapture).toHaveLength(1);
    expect(schemaCapture[0]).toEqual({ schema: { testTable: 'test_items' } });
  });

  it('should return tenant C data (3 items)', async () => {
    const result = await withTenantContext(TENANT_C, () =>
      adapter.withClient(async (db) => {
        return db.execute('SELECT * FROM test_items');
      }),
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = (result as any).rows as Array<{ tenant_id: string }>;
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.tenant_id).toBe(TENANT_C);
    }
  });
});

