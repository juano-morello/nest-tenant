import { of, throwError, lastValueFrom } from 'rxjs';
import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BypassRLSInterceptor } from '../../../src/interceptors/bypass-rls.interceptor';
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { BYPASS_RLS_KEY } from '../../../src/constants';
import { TENANT_BYPASS } from '../../../src/events/tenant.events';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';

function createMockContext(handlerName = 'getAllData', className = 'AdminController'): ExecutionContext {
  // eslint-disable-next-line @typescript-eslint/ban-types
  const handler = { name: handlerName } as Function;
  // eslint-disable-next-line @typescript-eslint/ban-types
  const cls = { name: className } as Function;
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({
      getRequest: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createMockCallHandler(response: any = 'ok'): CallHandler {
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
  let reflector: Partial<Reflector>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockStore: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockEventEmitter: any;
  let defaultOptions: TenantModuleOptions;

  beforeEach(() => {
    reflector = {
      get: jest.fn().mockReturnValue(false),
    };
    mockStore = {
      setBypass: jest.fn(),
      setBypassMetadata: jest.fn(),
      getIdOrNull: jest.fn().mockReturnValue('tenant-abc'),
      getRequestId: jest.fn().mockReturnValue('req-123'),
    };
    mockEventEmitter = {
      emit: jest.fn(),
    };
    defaultOptions = {
      resolver: { type: 'header' },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      database: { pool: {} as any },
    };
  });

  const createInterceptor = (
    bypassOptions?: { auditEnabled?: boolean },
  ): BypassRLSInterceptor => {
    return new BypassRLSInterceptor(
      reflector as Reflector,
      { ...defaultOptions, bypass: bypassOptions } as TenantModuleOptions,
      mockStore,
      mockEventEmitter,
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

