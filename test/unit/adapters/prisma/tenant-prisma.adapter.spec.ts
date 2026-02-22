import { TenantPrismaAdapter, TenantPrismaClient } from '../../../../src/adapters/prisma/tenant-prisma.adapter';
import { TenantContext } from '../../../../src/context/tenant-context.service';

function createMockPrismaClient(): jest.Mocked<
  Pick<TenantPrismaClient, '$executeRawUnsafe' | '$queryRawUnsafe' | '$transaction'>
> & { $transaction: jest.Mock } {
  const mock = {
    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
    $queryRawUnsafe: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
  };

  // By default, $transaction calls the callback with a tx client
  // that has the same methods as the base client
  mock.$transaction.mockImplementation(async (fn: (tx: TenantPrismaClient) => Promise<unknown>) => {
    const txClient: TenantPrismaClient = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      $executeRawUnsafe: jest.fn().mockResolvedValue(1),
      $queryRaw: jest.fn().mockResolvedValue([]),
      $queryRawUnsafe: jest.fn().mockResolvedValue([]),
      user: { findMany: jest.fn().mockResolvedValue([{ id: 1 }]) },
    };
    return fn(txClient);
  });

  return mock;
}

function createMockTenantContext(): jest.Mocked<Pick<TenantContext, 'getId'>> {
  return {
    getId: jest.fn().mockReturnValue('tenant-abc'),
  };
}

describe('TenantPrismaAdapter', () => {
  let mockPrismaClient: ReturnType<typeof createMockPrismaClient>;
  let mockTenantContext: ReturnType<typeof createMockTenantContext>;
  let adapter: TenantPrismaAdapter;

  beforeEach(() => {
    mockPrismaClient = createMockPrismaClient();
    mockTenantContext = createMockTenantContext();
    adapter = new TenantPrismaAdapter(
      mockTenantContext as unknown as TenantContext,
      { client: mockPrismaClient as unknown as TenantPrismaClient },
    );
  });

  describe('withClient', () => {
    it('should start a Prisma transaction', async () => {
      await adapter.withClient(async () => 'result');

      expect(mockPrismaClient.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrismaClient.$transaction).toHaveBeenCalledWith(
        expect.any(Function),
      );
    });

    it('should execute SET LOCAL within the transaction', async () => {
      let capturedTx: TenantPrismaClient | undefined;

      mockPrismaClient.$transaction.mockImplementation(
        async (fn: (tx: TenantPrismaClient) => Promise<unknown>) => {
          const txClient: TenantPrismaClient = {
            $executeRaw: jest.fn().mockResolvedValue(1),
            $executeRawUnsafe: jest.fn().mockResolvedValue(1),
            $queryRaw: jest.fn().mockResolvedValue([]),
            $queryRawUnsafe: jest.fn().mockResolvedValue([]),
          };
          capturedTx = txClient;
          return fn(txClient);
        },
      );

      await adapter.withClient(async () => 'result');

      expect(capturedTx!.$executeRawUnsafe).toHaveBeenCalledWith(
        "SELECT set_config('app.current_tenant', $1, true)",
        'tenant-abc',
      );
    });

    it('should pass the transaction client to the callback', async () => {
      let receivedClient: TenantPrismaClient | undefined;

      await adapter.withClient(async (client) => {
        receivedClient = client;
        return 'result';
      });

      expect(receivedClient).toBeDefined();
      // The client should have Prisma methods
      expect(receivedClient!.$executeRawUnsafe).toBeDefined();
      expect(receivedClient!.$queryRawUnsafe).toBeDefined();
    });

    it('should return the callback result', async () => {
      const result = await adapter.withClient(async () => ({
        users: [{ id: 1, name: 'Alice' }],
      }));

      expect(result).toEqual({ users: [{ id: 1, name: 'Alice' }] });
    });

    it('should get tenant ID from TenantContext', async () => {
      await adapter.withClient(async () => 'result');

      expect(mockTenantContext.getId).toHaveBeenCalledTimes(1);
    });

    it('should propagate errors from the callback (triggering rollback)', async () => {
      mockPrismaClient.$transaction.mockImplementation(
        async (fn: (tx: TenantPrismaClient) => Promise<unknown>) => {
          const txClient: TenantPrismaClient = {
            $executeRaw: jest.fn().mockResolvedValue(1),
            $executeRawUnsafe: jest.fn().mockResolvedValue(1),
            $queryRaw: jest.fn().mockResolvedValue([]),
            $queryRawUnsafe: jest.fn().mockResolvedValue([]),
          };
          // Prisma $transaction auto-rollbacks when the callback throws
          return fn(txClient);
        },
      );

      await expect(
        adapter.withClient(async () => {
          throw new Error('callback error');
        }),
      ).rejects.toThrow('callback error');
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

