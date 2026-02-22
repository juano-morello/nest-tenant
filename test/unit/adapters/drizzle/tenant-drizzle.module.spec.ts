import { Test } from '@nestjs/testing';
import { Global, Logger, Module } from '@nestjs/common';
import {
  TenantDrizzleModule,
  TenantDrizzleOptions,
} from '../../../../src/adapters/drizzle/tenant-drizzle.module';
import { TenantDrizzleAdapter } from '../../../../src/adapters/drizzle/tenant-drizzle.adapter';
import { TenantContext } from '../../../../src/context/tenant-context.service';

// Mock drizzle-orm/node-postgres so loadDrizzleFn() succeeds.
// { virtual: true } is needed because drizzle-orm is not installed.
const mockDrizzleFn = jest.fn().mockReturnValue({});
jest.mock('drizzle-orm/node-postgres', () => ({
  drizzle: mockDrizzleFn,
}), { virtual: true });

// Mock TenantContext so we don't need the full TenantModule
const mockTenantContext = {
  withConnection: jest.fn(),
  getId: jest.fn().mockReturnValue('tenant-abc'),
};

/**
 * A fake @Global() module that provides TenantContext (simulating what TenantModule.forRoot() does).
 * Must be @Global() so TenantDrizzleModule can resolve TenantContext without importing this module directly.
 */
@Global()
@Module({
  providers: [{ provide: TenantContext, useValue: mockTenantContext }],
  exports: [TenantContext],
})
class FakeTenantModule {}

function mockDrizzleOrmResolvable(): void {
  const originalResolve = require.resolve;
  jest.spyOn(require, 'resolve' as never).mockImplementation(
    ((id: string) => {
      if (id === 'drizzle-orm') return '/fake/drizzle-orm/index.js';
      return originalResolve(id);
    }) as never,
  );
}

describe('TenantDrizzleModule', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('forRoot', () => {
    it('should register TenantDrizzleAdapter as a provider', async () => {
      mockDrizzleOrmResolvable();

      const moduleRef = await Test.createTestingModule({
        imports: [FakeTenantModule, TenantDrizzleModule.forRoot()],
      }).compile();

      const adapter = moduleRef.get(TenantDrizzleAdapter);
      expect(adapter).toBeDefined();
      expect(adapter).toBeInstanceOf(TenantDrizzleAdapter);

      await moduleRef.close();
    });

    it('should accept options with schema', async () => {
      mockDrizzleOrmResolvable();

      const options: TenantDrizzleOptions = {
        schema: { users: {} },
      };

      const moduleRef = await Test.createTestingModule({
        imports: [FakeTenantModule, TenantDrizzleModule.forRoot(options)],
      }).compile();

      const adapter = moduleRef.get(TenantDrizzleAdapter);
      expect(adapter).toBeDefined();

      await moduleRef.close();
    });
  });

  describe('forRootAsync', () => {
    it('should register TenantDrizzleAdapter with async factory', async () => {
      mockDrizzleOrmResolvable();

      const moduleRef = await Test.createTestingModule({
        imports: [
          FakeTenantModule,
          TenantDrizzleModule.forRootAsync({
            useFactory: () => ({ schema: { users: {} } }),
          }),
        ],
      }).compile();

      const adapter = moduleRef.get(TenantDrizzleAdapter);
      expect(adapter).toBeDefined();
      expect(adapter).toBeInstanceOf(TenantDrizzleAdapter);

      await moduleRef.close();
    });
  });

  describe('peer dependency check', () => {
    it('should throw meaningful error if drizzle-orm is not installed', async () => {
      // Mock require.resolve to simulate missing drizzle-orm
      const originalResolve = require.resolve;
      jest.spyOn(require, 'resolve' as never).mockImplementation(
        ((id: string) => {
          if (id === 'drizzle-orm') {
            throw new Error("Cannot find module 'drizzle-orm'");
          }
          return originalResolve(id);
        }) as never,
      );

      const moduleRef = await Test.createTestingModule({
        imports: [FakeTenantModule, TenantDrizzleModule.forRoot()],
      }).compile();

      // onModuleInit is called during init() — it should throw
      await expect(moduleRef.init()).rejects.toThrow(
        'drizzle-orm is required for TenantDrizzleModule. Install it: npm install drizzle-orm',
      );

      await moduleRef.close().catch(() => {});
    });
  });
});

