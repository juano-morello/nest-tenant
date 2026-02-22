import { of, throwError, lastValueFrom } from 'rxjs';
import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Pool } from 'pg';
import { BypassRLSInterceptor } from '../../../src/interceptors/bypass-rls.interceptor';
import { TENANT_BYPASS } from '../../../src/events/tenant.events';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';
import { TenantStore } from '../../../src/context/tenant-store';
import {
  createMockTenantStore,
  createMockPool,
  createMockEventEmitter,
  createMockReflector,
} from '../../test-utils/mock-factories';

function createMockContext(handlerName = 'getAllData', className = 'AdminController'): ExecutionContext {
  const handler = { name: handlerName } as (...args: unknown[]) => unknown;
  const cls = { name: className } as (...args: unknown[]) => unknown;
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({
      getRequest: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

function createMockCallHandler(response: unknown = 'ok'): CallHandler {
  return {
    handle: () => of(response),
  };
}

function createErrorCallHandler(error: Error): CallHandler {
  return {
    handle: () => throwError(() => error),
  };
}

describe('BypassRLSInterceptor', () => {
  let reflector: ReturnType<typeof createMockReflector>;
  let mockStore: ReturnType<typeof createMockTenantStore>;
  let mockEventEmitter: ReturnType<typeof createMockEventEmitter>;
  let defaultOptions: TenantModuleOptions;

  beforeEach(() => {
    reflector = createMockReflector();
    mockStore = createMockTenantStore();
    mockEventEmitter = createMockEventEmitter();
    defaultOptions = {
      resolver: { type: 'header' },
      database: { pool: createMockPool() as unknown as Pool },
    };
  });

  const createInterceptor = (
    bypassOptions?: { auditEnabled?: boolean },
  ): BypassRLSInterceptor => {
    return new BypassRLSInterceptor(
      reflector as unknown as Reflector,
      { ...defaultOptions, bypass: bypassOptions } as TenantModuleOptions,
      mockStore as unknown as TenantStore,
      mockEventEmitter as unknown as EventEmitter2,
    );
  };

  it('should set bypass flag when @BypassRLS() metadata is present', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const interceptor = createInterceptor();
    const ctx = createMockContext();
    const next = createMockCallHandler();

    await lastValueFrom(interceptor.intercept(ctx, next));
    expect(mockStore.setBypass).toHaveBeenCalledWith(true);
  });

  it('should not set bypass flag on non-decorated handlers', async () => {
    (reflector.get as jest.Mock).mockReturnValue(undefined);
    const interceptor = createInterceptor();
    const ctx = createMockContext();
    const next = createMockCallHandler();

    await lastValueFrom(interceptor.intercept(ctx, next));
    expect(mockStore.setBypass).not.toHaveBeenCalled();
  });

  it('should reset bypass flag on handler completion (success)', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const interceptor = createInterceptor();
    const ctx = createMockContext();
    const next = createMockCallHandler();

    await lastValueFrom(interceptor.intercept(ctx, next));
    // setBypass(true) then setBypass(false) via finalize
    expect(mockStore.setBypass).toHaveBeenCalledWith(true);
    expect(mockStore.setBypass).toHaveBeenCalledWith(false);
  });

  it('should reset bypass flag on handler error', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const interceptor = createInterceptor();
    const ctx = createMockContext();
    const next = createErrorCallHandler(new Error('boom'));

    try {
      await lastValueFrom(interceptor.intercept(ctx, next));
    } catch {
      // expected
    }
    expect(mockStore.setBypass).toHaveBeenCalledWith(false);
  });

  it('should emit audit event with handler metadata', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const interceptor = createInterceptor();
    const ctx = createMockContext('getAllData', 'AdminController');
    const next = createMockCallHandler();

    await lastValueFrom(interceptor.intercept(ctx, next));
    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      TENANT_BYPASS,
      expect.objectContaining({
        tenantId: 'tenant-abc',
        method: 'getAllData',
        className: 'AdminController',
        requestId: 'req-123',
        timestamp: expect.any(Date),
      }),
    );
  });

  it('should store bypass metadata (method/className) in TenantStore', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const interceptor = createInterceptor();
    const ctx = createMockContext('getAllData', 'AdminController');
    const next = createMockCallHandler();

    await lastValueFrom(interceptor.intercept(ctx, next));
    expect(mockStore.setBypassMetadata).toHaveBeenCalledWith('getAllData', 'AdminController');
  });

  it('should not store bypass metadata on non-decorated handlers', async () => {
    (reflector.get as jest.Mock).mockReturnValue(undefined);
    const interceptor = createInterceptor();
    const ctx = createMockContext();
    const next = createMockCallHandler();

    await lastValueFrom(interceptor.intercept(ctx, next));
    expect(mockStore.setBypassMetadata).not.toHaveBeenCalled();
  });

  it('should not emit audit event when auditEnabled is false', async () => {
    (reflector.get as jest.Mock).mockReturnValue(true);
    const interceptor = createInterceptor({ auditEnabled: false });
    const ctx = createMockContext();
    const next = createMockCallHandler();

    await lastValueFrom(interceptor.intercept(ctx, next));
    expect(mockEventEmitter.emit).not.toHaveBeenCalled();
  });
});

