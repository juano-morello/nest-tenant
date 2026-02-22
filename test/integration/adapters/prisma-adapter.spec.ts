import { Test } from '@nestjs/testing';
import { Pool, PoolClient } from 'pg';
import { TenantModule } from '../../../src';
import {
  TenantPrismaAdapter,
  TenantPrismaClient,
  TENANT_PRISMA_OPTIONS,
} from '../../../src/adapters/prisma/tenant-prisma.adapter';
import { TenantStore } from '../../../src/context/tenant-store';
import { getAppUserPool, getSuperuserPool } from '../test-utils/postgres-container';
import { cleanAndReseed } from '../test-utils/cleanup';
import { TENANT_A, TENANT_B, TENANT_C } from '../test-utils/seed-tenants';

/**
 * Integration tests for the Prisma adapter (TenantPrismaAdapter).
 *
 * The Prisma adapter uses `prismaClient.$transaction()` to open an interactive
 * transaction, then calls `tx.$executeRawUnsafe()` for SET LOCAL. Since we
 * can't install @prisma/client (it requires `prisma generate`), we create a
 * mock PrismaClient that delegates to a real PostgreSQL connection.
 *
 * This tests the adapter's core behavior: SET LOCAL is applied within the
 * transaction, RLS isolation works, and errors cause rollback.
 */

/**
 * Creates a mock PrismaClient backed by a real pg.Pool.
 * Implements $transaction and $executeRawUnsafe using raw pg connections.
 */
function createMockPrismaClient(pool: Pool): TenantPrismaClient & {
  $transaction: <R>(fn: (tx: TenantPrismaClient) => Promise<R>) => Promise<R>;
} {
  return {
    $executeRaw: async () => 0,
    $executeRawUnsafe: async () => 0,
    $queryRaw: async <T = unknown>(): Promise<T> => [] as unknown as T,
    $queryRawUnsafe: async <T = unknown>(): Promise<T> => [] as unknown as T,

    /**
     * Mock interactive $transaction: acquires a real PG connection,
     * wraps it in a transaction, and provides a tx client that
     * delegates $executeRawUnsafe and $queryRawUnsafe to the connection.
     */
    $transaction: async <R>(fn: (tx: TenantPrismaClient) => Promise<R>): Promise<R> => {
      const client: PoolClient = await pool.connect();
      try {
        await client.query('BEGIN');

        const tx: TenantPrismaClient = {
          $executeRaw: async () => 0,
          $executeRawUnsafe: async (query: string, ...values: unknown[]): Promise<number> => {
            const result = await client.query(query, values);
            return result.rowCount ?? 0;
          },
          $queryRaw: async <T = unknown>(): Promise<T> => [] as unknown as T,
          $queryRawUnsafe: async <T = unknown>(query: string, ...values: unknown[]): Promise<T> => {
            const result = await client.query(query, values);
            return result.rows as T;
          },
        };

        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

describe('Prisma Adapter Integration', () => {
  let adapter: TenantPrismaAdapter;
  let tenantStore: TenantStore;
  let appPool: Pool;
  let superPool: Pool;

  beforeAll(async () => {
    appPool = getAppUserPool();
    superPool = getSuperuserPool();

    const mockPrisma = createMockPrismaClient(appPool);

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
          provide: TENANT_PRISMA_OPTIONS,
          useValue: { client: mockPrisma },
        },
        TenantPrismaAdapter,
      ],
    }).compile();

    adapter = moduleRef.get(TenantPrismaAdapter);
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
    const rows = await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (tx) => {
        return tx.$queryRawUnsafe<Array<{ tenant_id: string }>>('SELECT * FROM test_items');
      }),
    );

    expect(rows).toHaveLength(2);
    for (const row of rows as Array<{ tenant_id: string }>) {
      expect(row.tenant_id).toBe(TENANT_A);
    }
  });

  it('should return only tenant B data via withClient()', async () => {
    const rows = await withTenantContext(TENANT_B, () =>
      adapter.withClient(async (tx) => {
        return tx.$queryRawUnsafe<Array<{ tenant_id: string }>>('SELECT * FROM test_items');
      }),
    );

    expect(rows).toHaveLength(1);
    expect((rows as Array<{ tenant_id: string }>)[0].tenant_id).toBe(TENANT_B);
  });

  it('should isolate tenant A from tenant B data', async () => {
    const rows = await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (tx) => {
        return tx.$queryRawUnsafe<unknown[]>(
          "SELECT * FROM test_items WHERE name = 'Item B1'",
        );
      }),
    );

    expect(rows).toHaveLength(0);
  });

  it('should handle INSERT with correct tenant_id via $executeRawUnsafe', async () => {
    await withTenantContext(TENANT_A, () =>
      adapter.withClient(async (tx) => {
        await tx.$executeRawUnsafe(
          'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
          TENANT_A,
          'Prisma Item A',
        );
      }),
    );

    const result = await superPool.query(
      "SELECT * FROM test_items WHERE name = 'Prisma Item A'",
    );
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].tenant_id).toBe(TENANT_A);
  });

  it('should reject INSERT with wrong tenant_id (RLS violation)', async () => {
    await expect(
      withTenantContext(TENANT_A, () =>
        adapter.withClient(async (tx) => {
          await tx.$executeRawUnsafe(
            'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
            TENANT_B,
            'hacked',
          );
        }),
      ),
    ).rejects.toThrow();
  });

  it('should rollback on error and not leak data', async () => {
    try {
      await withTenantContext(TENANT_A, () =>
        adapter.withClient(async (tx) => {
          await tx.$executeRawUnsafe(
            'INSERT INTO test_items (tenant_id, name) VALUES ($1, $2)',
            TENANT_A,
            'should-rollback-prisma',
          );
          throw new Error('Intentional error');
        }),
      );
    } catch {
      // Expected
    }

    const result = await superPool.query(
      "SELECT * FROM test_items WHERE name = 'should-rollback-prisma'",
    );
    expect(result.rows).toHaveLength(0);
  });

  it('should return tenant C data (3 items)', async () => {
    const rows = await withTenantContext(TENANT_C, () =>
      adapter.withClient(async (tx) => {
        return tx.$queryRawUnsafe<Array<{ tenant_id: string }>>('SELECT * FROM test_items');
      }),
    );

    expect(rows).toHaveLength(3);
    for (const row of rows as Array<{ tenant_id: string }>) {
      expect(row.tenant_id).toBe(TENANT_C);
    }
  });
});

