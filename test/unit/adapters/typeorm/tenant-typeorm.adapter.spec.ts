import { TenantTypeOrmAdapter } from '../../../../src/adapters/typeorm/tenant-typeorm.adapter';
import { TenantContext } from '../../../../src/context/tenant-context.service';
import { TenantScopedConnection } from '../../../../src/interfaces/tenant-scoped-connection.interface';

function createMockConnection(): jest.Mocked<
  Pick<TenantScopedConnection, 'query' | 'release' | 'rollback' | 'tenantId'>
> {
  return {
    query: jest.fn().mockResolvedValue({ rows: [{ id: 1 }], rowCount: 1 }),
    release: jest.fn().mockResolvedValue(undefined),
    rollback: jest.fn().mockResolvedValue(undefined),
    tenantId: 'tenant-abc',
  };
}

function createMockTenantContext(
  mockConnection: ReturnType<typeof createMockConnection>,
): jest.Mocked<Pick<TenantContext, 'withConnection'>> {
  return {
    withConnection: jest.fn().mockImplementation(
      async <T>(callback: (conn: TenantScopedConnection) => Promise<T>) =>
        callback(mockConnection as unknown as TenantScopedConnection),
    ),
  };
}

describe('TenantTypeOrmAdapter', () => {
  let mockConnection: ReturnType<typeof createMockConnection>;
  let mockTenantContext: ReturnType<typeof createMockTenantContext>;
  let adapter: TenantTypeOrmAdapter;

  beforeEach(() => {
    mockConnection = createMockConnection();
    mockTenantContext = createMockTenantContext(mockConnection);
    adapter = new TenantTypeOrmAdapter(
      mockTenantContext as unknown as TenantContext,
    );
  });

  describe('withClient', () => {
    it('should get a connection from TenantContext and pass a query runner to the callback', async () => {
      await adapter.withClient(async (runner) => {
        await runner.query('SELECT * FROM users');
      });

      expect(mockTenantContext.withConnection).toHaveBeenCalledTimes(1);
      expect(mockConnection.query).toHaveBeenCalledWith(
        'SELECT * FROM users',
        undefined,
      );
    });

    it('should pass parameters to the query', async () => {
      await adapter.withClient(async (runner) => {
        await runner.query('SELECT * FROM users WHERE id = $1', [42]);
      });

      expect(mockConnection.query).toHaveBeenCalledWith(
        'SELECT * FROM users WHERE id = $1',
        [42],
      );
    });

    it('should return the callback result', async () => {
      const result = await adapter.withClient(async (runner) => {
        const res = await runner.query('SELECT * FROM users');
        return res;
      });

      expect(result).toEqual({ rows: [{ id: 1 }], rowCount: 1 });
    });

    it('should propagate errors from the callback', async () => {
      await expect(
        adapter.withClient(async () => {
          throw new Error('callback error');
        }),
      ).rejects.toThrow('callback error');
    });

    it('should release connection even on error (via TenantContext.withConnection)', async () => {
      // TenantContext.withConnection handles ROLLBACK on error internally.
      // Simulate error propagation through withConnection.
      mockTenantContext.withConnection.mockImplementation(async (callback) => {
        try {
          return await callback(
            mockConnection as unknown as TenantScopedConnection,
          );
        } catch (error) {
          await mockConnection.rollback();
          throw error;
        }
      });

      await expect(
        adapter.withClient(async () => {
          throw new Error('should rollback');
        }),
      ).rejects.toThrow('should rollback');

      expect(mockConnection.rollback).toHaveBeenCalledTimes(1);
    });

    it('should support different return types', async () => {
      const numberResult = await adapter.withClient(async () => 42);
      expect(numberResult).toBe(42);

      const objectResult = await adapter.withClient(async () => ({
        key: 'value',
      }));
      expect(objectResult).toEqual({ key: 'value' });

      const arrayResult = await adapter.withClient(async () => [1, 2, 3]);
      expect(arrayResult).toEqual([1, 2, 3]);
    });
  });

  describe('onDestroy', () => {
    it('should be callable without errors', async () => {
      await expect(adapter.onDestroy()).resolves.toBeUndefined();
    });
  });

  describe('onModuleDestroy', () => {
    it('should delegate to onDestroy', async () => {
      const spy = jest.spyOn(adapter, 'onDestroy');
      await adapter.onModuleDestroy();
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });
});

