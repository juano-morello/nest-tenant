import { Pool } from 'pg';
import { Logger } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';

// Mock transitive dependencies to avoid compilation errors from other agents' in-progress work
jest.mock('../../src/resolvers/resolver.factory', () => ({ ResolverFactory: {} }));
jest.mock('../../src/context/tenant-store', () => ({ TenantStore: class {} }));
jest.mock('../../src/context/tenant-context.middleware', () => ({ TenantContextMiddleware: class {} }));
jest.mock('../../src/context/tenant-context.service', () => ({ TenantContext: class {} }));
jest.mock('../../src/session/session-manager', () => ({ SessionManager: class {} }));
jest.mock('../../src/session/tenant-aware-pool', () => ({ TenantAwarePool: class {} }));
// ConnectionTracker is NOT mocked — we use the real implementation for onModuleDestroy tests
jest.mock('../../src/session/bypass.service', () => ({ BypassService: class {} }));
jest.mock('../../src/guards/tenant.guard', () => ({ TenantGuard: class {} }));
jest.mock('../../src/interceptors/bypass-rls.interceptor', () => ({ BypassRLSInterceptor: class {} }));
jest.mock('@nestjs/event-emitter', () => ({ EventEmitterModule: { forRoot: () => ({}) } }));

import { TenantModule } from '../../src/tenant.module';
import { TenantModuleOptions } from '../../src/interfaces/tenant-module-options.interface';
import { TenantStore } from '../../src/context/tenant-store';
import { ConnectionTracker } from '../../src/session/connection-tracker';
import { TenantGuard } from '../../src/guards/tenant.guard';

function createMockPool() {
  const mockClient = {
    query: jest.fn().mockResolvedValue({}),
    release: jest.fn(),
  };
  return {
    connect: jest.fn().mockResolvedValue(mockClient),
  };
}

function createModule(options: TenantModuleOptions, tracker?: ConnectionTracker): TenantModule {
  return new (TenantModule as unknown as new (options: TenantModuleOptions, tracker: ConnectionTracker) => TenantModule)(options, tracker ?? new ConnectionTracker());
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
      const pool = createMockPool() as unknown as Pool;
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
      const pool = createMockPool() as unknown as Pool;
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
      const pool = createMockPool() as unknown as Pool;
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

  describe('forRoot — guard registration', () => {
    it('should NOT include APP_GUARD provider when guard.enabled is false', () => {
      const pool = createMockPool() as unknown as Pool;
      const result = TenantModule.forRoot({
        resolver: { type: 'header' },
        database: { pool },
        guard: { enabled: false },
      });

      const guardProvider = (result.providers ?? []).find(
        (p) => (p as unknown as Record<string, unknown>).provide === APP_GUARD,
      );
      expect(guardProvider).toBeUndefined();
    });

    it('should include APP_GUARD provider when guard.enabled is undefined (default)', () => {
      const pool = createMockPool() as unknown as Pool;
      const result = TenantModule.forRoot({
        resolver: { type: 'header' },
        database: { pool },
      });

      const guardProvider = (result.providers ?? []).find(
        (p) => (p as unknown as Record<string, unknown>).provide === APP_GUARD,
      );
      expect(guardProvider).toBeDefined();
      expect((guardProvider as unknown as Record<string, unknown>).useClass).toBe(TenantGuard);
    });
  });

  describe('forRootAsync — conditional guard registration', () => {
    it('should register a no-op guard when guard.enabled is false', () => {
      const result = TenantModule.forRootAsync({
        useFactory: () => ({
          resolver: { type: 'header' as const },
          database: { pool: createMockPool() as unknown as Pool },
          guard: { enabled: false },
        }),
      });

      const guardProvider = (result.providers ?? []).find(
        (p) => (p as unknown as Record<string, unknown>).provide === APP_GUARD,
      );
      expect(guardProvider).toBeDefined();
      // The provider should be a factory provider
      expect((guardProvider as unknown as Record<string, unknown>).useFactory).toBeDefined();

      // Invoke the factory with guard.enabled: false options
      const disabledOptions: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool: createMockPool() as unknown as Pool },
        guard: { enabled: false },
      };
      const mockReflector = {} as unknown as Reflector;
      const mockStore = {} as unknown as TenantStore;
      const guard = ((guardProvider as unknown as Record<string, unknown>).useFactory as (...args: unknown[]) => unknown)(disabledOptions, mockReflector, mockStore) as { canActivate: () => boolean };

      // Should be a no-op guard (not a TenantGuard instance)
      expect(guard).not.toBeInstanceOf(TenantGuard);
      expect(guard.canActivate()).toBe(true);
    });

    it('should register TenantGuard when guard.enabled is undefined (default)', () => {
      const result = TenantModule.forRootAsync({
        useFactory: () => ({
          resolver: { type: 'header' as const },
          database: { pool: createMockPool() as unknown as Pool },
        }),
      });

      const guardProvider = (result.providers ?? []).find(
        (p) => (p as unknown as Record<string, unknown>).provide === APP_GUARD,
      );
      expect(guardProvider).toBeDefined();
      expect((guardProvider as unknown as Record<string, unknown>).useFactory).toBeDefined();

      // Invoke the factory with default options (guard.enabled not set)
      const defaultOptions: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool: createMockPool() as unknown as Pool },
      };
      const mockReflector = {} as unknown as Reflector;
      const mockStore = {} as unknown as TenantStore;
      const guard = ((guardProvider as unknown as Record<string, unknown>).useFactory as (...args: unknown[]) => unknown)(defaultOptions, mockReflector, mockStore);

      // Should be a TenantGuard instance
      expect(guard).toBeInstanceOf(TenantGuard);
    });

    it('should register TenantGuard when guard.enabled is true', () => {
      const result = TenantModule.forRootAsync({
        useFactory: () => ({
          resolver: { type: 'header' as const },
          database: { pool: createMockPool() as unknown as Pool },
          guard: { enabled: true },
        }),
      });

      const guardProvider = (result.providers ?? []).find(
        (p) => (p as unknown as Record<string, unknown>).provide === APP_GUARD,
      );
      expect(guardProvider).toBeDefined();

      const enabledOptions: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool: createMockPool() as unknown as Pool },
        guard: { enabled: true },
      };
      const mockReflector = {} as unknown as Reflector;
      const mockStore = {} as unknown as TenantStore;
      const guard = ((guardProvider as unknown as Record<string, unknown>).useFactory as (...args: unknown[]) => unknown)(enabledOptions, mockReflector, mockStore);

      expect(guard).toBeInstanceOf(TenantGuard);
    });
  });

  describe('onModuleDestroy — connection drain', () => {
    let logSpy: jest.SpyInstance;
    let errorSpy: jest.SpyInstance;

    beforeEach(() => {
      logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
      errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    });

    it('should proceed immediately when no active connections', async () => {
      const pool = createMockPool() as unknown as Pool;
      const options: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool },
      };
      const tracker = new ConnectionTracker();
      const mod = createModule(options, tracker);

      await mod.onModuleDestroy();

      expect(warnSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('Waiting for'),
      );
    });

    it('should log warning and wait when active connections exist', async () => {
      const pool = createMockPool() as unknown as Pool;
      const options: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool, shutdownTimeoutMs: 1000 },
      };
      const tracker = new ConnectionTracker();
      tracker.increment();
      const mod = createModule(options, tracker);

      // Simulate connection draining after a short delay
      setTimeout(() => tracker.decrement(), 50);

      await mod.onModuleDestroy();

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Waiting for 1 active connection(s) to drain'),
      );
      expect(logSpy).toHaveBeenCalledWith(
        'All connections drained successfully',
      );
    });

    it('should timeout and log error when connections do not drain', async () => {
      const pool = createMockPool() as unknown as Pool;
      const options: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool, shutdownTimeoutMs: 50 },
      };
      const tracker = new ConnectionTracker();
      tracker.increment(); // Never released
      const mod = createModule(options, tracker);

      await mod.onModuleDestroy();

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Waiting for 1 active connection(s) to drain'),
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Shutdown timeout (50ms) exceeded'),
      );
    });

    it('should use default timeout of 5000ms when not configured', async () => {
      const pool = createMockPool() as unknown as Pool;
      const options: TenantModuleOptions = {
        resolver: { type: 'header' },
        database: { pool },
      };
      const tracker = new ConnectionTracker();
      tracker.increment();
      const mod = createModule(options, tracker);

      // Drain quickly so we don't wait 5 seconds
      setTimeout(() => tracker.decrement(), 10);

      await mod.onModuleDestroy();

      expect(logSpy).toHaveBeenCalledWith(
        'All connections drained successfully',
      );
    });
  });
});

