import { Test } from '@nestjs/testing';
import { Global, Logger, Module } from '@nestjs/common';
import {
  TenantPrismaModule,
  TenantPrismaOptions,
} from '../../../../src/adapters/prisma/tenant-prisma.module';
import { TenantPrismaAdapter, TenantPrismaClient } from '../../../../src/adapters/prisma/tenant-prisma.adapter';
import { TenantContext } from '../../../../src/context/tenant-context.service';

// Mock TenantContext so we don't need the full TenantModule
const mockTenantContext = {
  withConnection: jest.fn(),
  getId: jest.fn().mockReturnValue('tenant-abc'),
};

/**
 * A fake @Global() module that provides TenantContext (simulating what TenantModule.forRoot() does).
 * Must be @Global() so TenantPrismaModule can resolve TenantContext without importing this module directly.
 */
@Global()
@Module({
  providers: [{ provide: TenantContext, useValue: mockTenantContext }],
  exports: [TenantContext],
})
class FakeTenantModule {}

/** Create a mock PrismaClient for testing. */
function createMockPrismaClient(): TenantPrismaClient {
  return {
    $executeRaw: jest.fn().mockResolvedValue(1),
    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
    $queryRaw: jest.fn().mockResolvedValue([]),
    $queryRawUnsafe: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn().mockImplementation(async (fn: (tx: Record<string, unknown>) => Promise<unknown>) => fn({})),
    $disconnect: jest.fn().mockResolvedValue(undefined),
  } as unknown as TenantPrismaClient;
}

function mockPrismaClientResolvable(): void {
  const originalResolve = require.resolve;
  jest.spyOn(require, 'resolve' as never).mockImplementation(
    ((id: string) => {
      if (id === '@prisma/client') return '/fake/prisma/client/index.js';
      return originalResolve(id);
    }) as never,
  );
}

describe('TenantPrismaModule', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('forRoot', () => {
    it('should register TenantPrismaAdapter as a provider', async () => {
      mockPrismaClientResolvable();

      const mockClient = createMockPrismaClient();
      const moduleRef = await Test.createTestingModule({
        imports: [
          FakeTenantModule,
          TenantPrismaModule.forRoot({ client: mockClient }),
        ],
      }).compile();

      const adapter = moduleRef.get(TenantPrismaAdapter);
      expect(adapter).toBeDefined();
      expect(adapter).toBeInstanceOf(TenantPrismaAdapter);

      await moduleRef.close();
    });

    it('should accept options with a PrismaClient', async () => {
      mockPrismaClientResolvable();

      const mockClient = createMockPrismaClient();
      const options: TenantPrismaOptions = { client: mockClient };

      const moduleRef = await Test.createTestingModule({
        imports: [FakeTenantModule, TenantPrismaModule.forRoot(options)],
      }).compile();

      const adapter = moduleRef.get(TenantPrismaAdapter);
      expect(adapter).toBeDefined();

      await moduleRef.close();
    });
  });

  describe('forRootAsync', () => {
    it('should register TenantPrismaAdapter with async factory', async () => {
      mockPrismaClientResolvable();

      const mockClient = createMockPrismaClient();
      const moduleRef = await Test.createTestingModule({
        imports: [
          FakeTenantModule,
          TenantPrismaModule.forRootAsync({
            useFactory: () => ({ client: mockClient }),
          }),
        ],
      }).compile();

      const adapter = moduleRef.get(TenantPrismaAdapter);
      expect(adapter).toBeDefined();
      expect(adapter).toBeInstanceOf(TenantPrismaAdapter);

      await moduleRef.close();
    });
  });

  describe('peer dependency check', () => {
    it('should throw meaningful error if @prisma/client is not installed', async () => {
      // Mock require.resolve to simulate missing @prisma/client
      const originalResolve = require.resolve;
      jest.spyOn(require, 'resolve' as never).mockImplementation(
        ((id: string) => {
          if (id === '@prisma/client') {
            throw new Error("Cannot find module '@prisma/client'");
          }
          return originalResolve(id);
        }) as never,
      );

      const mockClient = createMockPrismaClient();
      const moduleRef = await Test.createTestingModule({
        imports: [
          FakeTenantModule,
          TenantPrismaModule.forRoot({ client: mockClient }),
        ],
      }).compile();

      // onModuleInit is called during init() — it should throw
      await expect(moduleRef.init()).rejects.toThrow(
        '@prisma/client is required for TenantPrismaModule. Install it: npm install @prisma/client',
      );

      await moduleRef.close().catch(() => {});
    });
  });
});

