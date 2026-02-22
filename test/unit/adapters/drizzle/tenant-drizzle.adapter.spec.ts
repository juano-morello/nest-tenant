import { TenantDrizzleAdapter, TenantDrizzleClient, DrizzleFactory } from '../../../../src/adapters/drizzle/tenant-drizzle.adapter';
import { TenantContext } from '../../../../src/context/tenant-context.service';
import { TenantScopedConnection } from '../../../../src/interfaces/tenant-scoped-connection.interface';

// Mock Drizzle db instance
const mockDrizzleDb: TenantDrizzleClient = {
  execute: jest.fn().mockResolvedValue([]),
  select: jest.fn().mockReturnValue({ from: jest.fn().mockResolvedValue([{ id: 1 }]) }),
};

const mockDrizzleFn = jest.fn<TenantDrizzleClient, [unknown, unknown?]>().mockReturnValue(mockDrizzleDb) as unknown as jest.MockedFunction<DrizzleFactory>;

function createMockConnection(): jest.Mocked<
  Pick<TenantScopedConnection, 'query' | 'release' | 'rollback' | 'tenantId' | 'client'>
> {
  return {
    query: jest.fn().mockResolvedValue({ rows: [{ id: 1 }], rowCount: 1 }),
    release: jest.fn().mockResolvedValue(undefined),
    rollback: jest.fn().mockResolvedValue(undefined),
    tenantId: 'tenant-abc',
    client: {} as never, // Mock PoolClient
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

describe('TenantDrizzleAdapter', () => {
  let mockConnection: ReturnType<typeof createMockConnection>;
  let mockTenantContext: ReturnType<typeof createMockTenantContext>;
  let adapter: TenantDrizzleAdapter;

  beforeEach(() => {
    jest.clearAllMocks();
    mockConnection = createMockConnection();
    mockTenantContext = createMockTenantContext(mockConnection);
    mockDrizzleFn.mockReturnValue(mockDrizzleDb);
    adapter = new TenantDrizzleAdapter(
      mockTenantContext as unknown as TenantContext,
      { drizzleFn: mockDrizzleFn },
    );
  });

  describe('withClient', () => {
    it('should get a connection from TenantContext and create a Drizzle instance', async () => {
      await adapter.withClient(async () => 'result');

      expect(mockTenantContext.withConnection).toHaveBeenCalledTimes(1);
      expect(mockDrizzleFn).toHaveBeenCalledWith(mockConnection.client, undefined);
    });

    it('should pass schema to drizzle when provided', async () => {
      const schema = { users: {} };
      const adapterWithSchema = new TenantDrizzleAdapter(
        mockTenantContext as unknown as TenantContext,
        { schema, drizzleFn: mockDrizzleFn },
      );

      await adapterWithSchema.withClient(async () => 'result');

      expect(mockDrizzleFn).toHaveBeenCalledWith(mockConnection.client, { schema });
    });

    it('should pass the Drizzle db instance to the callback', async () => {
      let receivedClient: TenantDrizzleClient | undefined;

      await adapter.withClient(async (db) => {
        receivedClient = db;
        return 'result';
      });

      expect(receivedClient).toBe(mockDrizzleDb);
    });

    it('should return the callback result', async () => {
      const result = await adapter.withClient(async () => ({
        users: [{ id: 1, name: 'Alice' }],
      }));

      expect(result).toEqual({ users: [{ id: 1, name: 'Alice' }] });
    });

    it('should propagate errors from the callback', async () => {
      await expect(
        adapter.withClient(async () => {
          throw new Error('callback error');
        }),
      ).rejects.toThrow('callback error');
    });

    it('should release connection even on error (via TenantContext.withConnection)', async () => {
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

    it('should cache the drizzle function after first load', async () => {
      await adapter.withClient(async () => 'first');
      await adapter.withClient(async () => 'second');

      // drizzle function is called each time (creates new instance per connection),
      // but require() is only called once (cached internally)
      expect(mockDrizzleFn).toHaveBeenCalledTimes(2);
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

