import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantGuard } from '../../../src/guards/tenant.guard';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';
import { TenantNotFoundError } from '../../../src/errors/tenant-not-found.error';

function createMockContext(overrides: {
  url?: string;
  handler?: Function;
  classRef?: Function;
} = {}): ExecutionContext {
  const handler = overrides.handler ?? (() => {});
  const classRef = overrides.classRef ?? class TestController {};
  return {
    getHandler: () => handler,
    getClass: () => classRef,
    switchToHttp: () => ({
      getRequest: () => ({
        url: overrides.url ?? '/test',
        path: overrides.url ?? '/test',
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('TenantGuard', () => {
  let reflector: Partial<Reflector>;
  let mockStore: any;
  let defaultOptions: TenantModuleOptions;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    };
    mockStore = {
      hasTenant: jest.fn().mockReturnValue(true),
    };
    defaultOptions = {
      resolver: { type: 'header' },
      database: { pool: {} as any },
    };
  });

  const createGuard = (options?: Partial<TenantModuleOptions>): TenantGuard => {
    return new TenantGuard(
      reflector as Reflector,
      { ...defaultOptions, ...options } as TenantModuleOptions,
      mockStore,
    );
  };

  it('should allow all requests when guard.enabled is false', () => {
    mockStore.hasTenant.mockReturnValue(false);
    const guard = createGuard({ guard: { enabled: false } });
    const ctx = createMockContext();
    expect(guard.canActivate(ctx)).toBe(true);
    // Verify it short-circuits: reflector and store should NOT be called
    expect(reflector.getAllAndOverride).not.toHaveBeenCalled();
    expect(mockStore.hasTenant).not.toHaveBeenCalled();
  });

  it('should allow request when tenant is present', () => {
    const guard = createGuard();
    const ctx = createMockContext();
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should allow request with @PublicRoute() decorator', () => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(true);
    mockStore.hasTenant.mockReturnValue(false);
    const guard = createGuard();
    const ctx = createMockContext();
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should allow request for excluded path', () => {
    mockStore.hasTenant.mockReturnValue(false);
    const guard = createGuard({ guard: { excludePaths: ['/health'] } });
    const ctx = createMockContext({ url: '/health' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should throw TenantNotFoundError when no tenant (default behavior)', () => {
    mockStore.hasTenant.mockReturnValue(false);
    const guard = createGuard();
    const ctx = createMockContext();
    expect(() => guard.canActivate(ctx)).toThrow(TenantNotFoundError);
  });

  it("should allow request when onMissingTenant is 'skip'", () => {
    mockStore.hasTenant.mockReturnValue(false);
    const guard = createGuard({ guard: { onMissingTenant: 'skip' } });
    const ctx = createMockContext();
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should strip query string when matching excludePaths', () => {
    mockStore.hasTenant.mockReturnValue(false);
    const guard = createGuard({ guard: { excludePaths: ['/health'] } });
    const ctx = createMockContext({ url: '/health?verbose=true' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should check class-level @PublicRoute() decorator', () => {
    // When getAllAndOverride is called with handler + class targets,
    // returning true means the class-level decorator was found
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(true);
    mockStore.hasTenant.mockReturnValue(false);
    const guard = createGuard();

    class PublicController {}
    const ctx = createMockContext({ classRef: PublicController });
    expect(guard.canActivate(ctx)).toBe(true);

    // Verify reflector was called with both handler and class
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining([
        expect.any(Function),
        expect.any(Function),
      ]),
    );
  });
});

