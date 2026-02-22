/* eslint-disable @typescript-eslint/no-explicit-any */
import { Logger } from '@nestjs/common';

// Mock transitive dependencies to avoid compilation errors from other agents' in-progress work
jest.mock('../../src/resolvers/resolver.factory', () => ({ ResolverFactory: {} }));
jest.mock('../../src/context/tenant-store', () => ({ TenantStore: class {} }));
jest.mock('../../src/context/tenant-context.middleware', () => ({ TenantContextMiddleware: class {} }));
jest.mock('../../src/context/tenant-context.service', () => ({ TenantContext: class {} }));
jest.mock('../../src/session/session-manager', () => ({ SessionManager: class {} }));
jest.mock('../../src/session/tenant-aware-pool', () => ({ TenantAwarePool: class {} }));
jest.mock('../../src/session/bypass.service', () => ({ BypassService: class {} }));
jest.mock('../../src/guards/tenant.guard', () => ({ TenantGuard: class {} }));
jest.mock('../../src/interceptors/bypass-rls.interceptor', () => ({ BypassRLSInterceptor: class {} }));
jest.mock('@nestjs/event-emitter', () => ({ EventEmitterModule: { forRoot: () => ({}) } }));

import { TenantModule } from '../../src/tenant.module';
import { TenantModuleOptions } from '../../src/interfaces/tenant-module-options.interface';

function createMockPool() {
  const mockClient = {
    query: jest.fn().mockResolvedValue({}),
    release: jest.fn(),
  };
  return {
    connect: jest.fn().mockResolvedValue(mockClient),
  };
}

function createModule(options: TenantModuleOptions): TenantModule {
  return new (TenantModule as any)(options);
}

describe('TenantModule', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('onModuleInit — propagateToLogs warning', () => {
    it('should log a warning when propagateToLogs is true', async () => {
      const pool = createMockPool() as any;
      const options: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool },
        context: { propagateToLogs: true },
      };

      const mod = createModule(options);
      await mod.onModuleInit();

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('propagateToLogs is enabled but this feature is not yet implemented'),
      );
    });

    it('should NOT log a warning when propagateToLogs is false', async () => {
      const pool = createMockPool() as any;
      const options: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool },
        context: { propagateToLogs: false },
      };

      const mod = createModule(options);
      await mod.onModuleInit();

      expect(warnSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('propagateToLogs'),
      );
    });

    it('should NOT log a warning when context is undefined', async () => {
      const pool = createMockPool() as any;
      const options: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool },
      };

      const mod = createModule(options);
      await mod.onModuleInit();

      expect(warnSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('propagateToLogs'),
      );
    });
  });
});

