import { Test } from '@nestjs/testing';
import { Global, Logger, Module } from '@nestjs/common';
import {
  TenantTypeOrmModule,
  TenantTypeOrmOptions,
} from '../../../../src/adapters/typeorm/tenant-typeorm.module';
import { TenantTypeOrmAdapter } from '../../../../src/adapters/typeorm/tenant-typeorm.adapter';
import { TenantContext } from '../../../../src/context/tenant-context.service';

// Mock TenantContext so we don't need the full TenantModule
const mockTenantContext = {
  withConnection: jest.fn(),
  getId: jest.fn().mockReturnValue('tenant-abc'),
};

/**
 * A fake @Global() module that provides TenantContext (simulating what TenantModule.forRoot() does).
 * Must be @Global() so TenantTypeOrmModule can resolve TenantContext without importing this module directly.
 */
@Global()
@Module({
  providers: [{ provide: TenantContext, useValue: mockTenantContext }],
  exports: [TenantContext],
})
class FakeTenantModule {}

function mockTypeOrmResolvable(): void {
  const originalResolve = require.resolve;
  jest.spyOn(require, 'resolve' as never).mockImplementation(
    ((id: string) => {
      if (id === 'typeorm') return '/fake/typeorm/index.js';
      return originalResolve(id);
    }) as never,
  );
}

describe('TenantTypeOrmModule', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('forRoot', () => {
    it('should register TenantTypeOrmAdapter as a provider', async () => {
      mockTypeOrmResolvable();

      const moduleRef = await Test.createTestingModule({
        imports: [FakeTenantModule, TenantTypeOrmModule.forRoot()],
      }).compile();

      const adapter = moduleRef.get(TenantTypeOrmAdapter);
      expect(adapter).toBeDefined();
      expect(adapter).toBeInstanceOf(TenantTypeOrmAdapter);

      await moduleRef.close();
    });

    it('should accept options', async () => {
      mockTypeOrmResolvable();

      const options: TenantTypeOrmOptions = {
        dataSourceOptions: { entities: [] },
      };

      const moduleRef = await Test.createTestingModule({
        imports: [FakeTenantModule, TenantTypeOrmModule.forRoot(options)],
      }).compile();

      const adapter = moduleRef.get(TenantTypeOrmAdapter);
      expect(adapter).toBeDefined();

      await moduleRef.close();
    });
  });

  describe('forRootAsync', () => {
    it('should register TenantTypeOrmAdapter with async factory', async () => {
      mockTypeOrmResolvable();

      const moduleRef = await Test.createTestingModule({
        imports: [
          FakeTenantModule,
          TenantTypeOrmModule.forRootAsync({
            useFactory: () => ({}),
          }),
        ],
      }).compile();

      const adapter = moduleRef.get(TenantTypeOrmAdapter);
      expect(adapter).toBeDefined();
      expect(adapter).toBeInstanceOf(TenantTypeOrmAdapter);

      await moduleRef.close();
    });
  });

  describe('peer dependency check', () => {
    it('should throw meaningful error if typeorm is not installed', async () => {
      // Mock require.resolve to simulate missing typeorm
      const originalResolve = require.resolve;
      jest.spyOn(require, 'resolve' as never).mockImplementation(
        ((id: string) => {
          if (id === 'typeorm') {
            throw new Error("Cannot find module 'typeorm'");
          }
          return originalResolve(id);
        }) as never,
      );

      const moduleRef = await Test.createTestingModule({
        imports: [FakeTenantModule, TenantTypeOrmModule.forRoot()],
      }).compile();

      // onModuleInit is called during init() — it should throw
      await expect(moduleRef.init()).rejects.toThrow(
        'TypeORM is required for TenantTypeOrmModule. Install it: npm install typeorm',
      );

      await moduleRef.close().catch(() => {});
    });
  });
});

