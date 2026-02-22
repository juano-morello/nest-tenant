import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantGuard } from '../../../src/guards/tenant.guard';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';
import { TenantNotFoundError } from '../../../src/errors/tenant-not-found.error';

function createMockContext(overrides: {
  url?: string;
  // eslint-disable-next-line @typescript-eslint/ban-types
  handler?: Function;
  // eslint-disable-next-line @typescript-eslint/ban-types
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

  describe('excludePaths wildcard patterns', () => {
    beforeEach(() => {
      mockStore.hasTenant.mockReturnValue(false);
    });

    it('should match wildcard pattern /api/* against /api/health', () => {
      const guard = createGuard({ guard: { excludePaths: ['/api/*'] } });
      const ctx = createMockContext({ url: '/api/health' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should match wildcard pattern /api/* against /api/v1/status', () => {
      const guard = createGuard({ guard: { excludePaths: ['/api/*'] } });
      const ctx = createMockContext({ url: '/api/v1/status' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should match wildcard pattern /health* against /health', () => {
      const guard = createGuard({ guard: { excludePaths: ['/health*'] } });
      const ctx = createMockContext({ url: '/health' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should match wildcard pattern /health* against /healthcheck', () => {
      const guard = createGuard({ guard: { excludePaths: ['/health*'] } });
      const ctx = createMockContext({ url: '/healthcheck' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should NOT match exact pattern /health against /healthcheck (backward compat)', () => {
      const guard = createGuard({ guard: { excludePaths: ['/health'] } });
      const ctx = createMockContext({ url: '/healthcheck' });
      expect(() => guard.canActivate(ctx)).toThrow(TenantNotFoundError);
    });

    it('should match wildcard pattern with query string stripped', () => {
      const guard = createGuard({ guard: { excludePaths: ['/api/public/*'] } });
      const ctx = createMockContext({ url: '/api/public/docs?format=json' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should support mixed exact and wildcard patterns', () => {
      const guard = createGuard({
        guard: { excludePaths: ['/health', '/api/public/*'] },
      });
      expect(guard.canActivate(createMockContext({ url: '/health' }))).toBe(true);
      expect(guard.canActivate(createMockContext({ url: '/api/public/docs' }))).toBe(true);
      expect(() => guard.canActivate(createMockContext({ url: '/other' }))).toThrow(TenantNotFoundError);
    });
  });

  describe('excludePaths RegExp patterns', () => {
    beforeEach(() => {
      mockStore.hasTenant.mockReturnValue(false);
    });

    it('should match RegExp pattern /^\\/health$/ against /health', () => {
      const guard = createGuard({ guard: { excludePaths: [/^\/health$/] } });
      const ctx = createMockContext({ url: '/health' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should NOT match RegExp pattern /^\\/health$/ against /healthcheck', () => {
      const guard = createGuard({ guard: { excludePaths: [/^\/health$/] } });
      const ctx = createMockContext({ url: '/healthcheck' });
      expect(() => guard.canActivate(ctx)).toThrow(TenantNotFoundError);
    });

    it('should match RegExp pattern with version segment', () => {
      const guard = createGuard({ guard: { excludePaths: [/^\/api\/v\d+\/docs/] } });
      const ctx = createMockContext({ url: '/api/v2/docs' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should match RegExp pattern with version segment for nested path', () => {
      const guard = createGuard({ guard: { excludePaths: [/^\/api\/v\d+\/docs/] } });
      const ctx = createMockContext({ url: '/api/v10/docs/swagger' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should strip query string before testing RegExp', () => {
      const guard = createGuard({ guard: { excludePaths: [/^\/health$/] } });
      const ctx = createMockContext({ url: '/health?verbose=true' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should support mixed string and RegExp patterns', () => {
      const guard = createGuard({
        guard: { excludePaths: ['/exact', /^\/regex-path$/] },
      });
      expect(guard.canActivate(createMockContext({ url: '/exact' }))).toBe(true);
      expect(guard.canActivate(createMockContext({ url: '/regex-path' }))).toBe(true);
      expect(() => guard.canActivate(createMockContext({ url: '/other' }))).toThrow(TenantNotFoundError);
    });

    it('should support mixed string, wildcard, and RegExp patterns', () => {
      const guard = createGuard({
        guard: { excludePaths: ['/health', '/api/public/*', /^\/docs\/v\d+/] },
      });
      expect(guard.canActivate(createMockContext({ url: '/health' }))).toBe(true);
      expect(guard.canActivate(createMockContext({ url: '/api/public/info' }))).toBe(true);
      expect(guard.canActivate(createMockContext({ url: '/docs/v3/guide' }))).toBe(true);
      expect(() => guard.canActivate(createMockContext({ url: '/private' }))).toThrow(TenantNotFoundError);
    });
  });

  describe('configurable httpStatus', () => {
    beforeEach(() => {
      mockStore.hasTenant.mockReturnValue(false);
    });

    it('should throw TenantNotFoundError with default 403 status', () => {
      const guard = createGuard();
      const ctx = createMockContext();
      try {
        guard.canActivate(ctx);
        fail('Expected TenantNotFoundError');
      } catch (e) {
        expect(e).toBeInstanceOf(TenantNotFoundError);
        expect((e as TenantNotFoundError).getStatus()).toBe(403);
      }
    });

    it('should throw TenantNotFoundError with custom httpStatus 401', () => {
      const guard = createGuard({ guard: { httpStatus: 401 } });
      const ctx = createMockContext();
      try {
        guard.canActivate(ctx);
        fail('Expected TenantNotFoundError');
      } catch (e) {
        expect(e).toBeInstanceOf(TenantNotFoundError);
        expect((e as TenantNotFoundError).getStatus()).toBe(401);
      }
    });

    it('should throw TenantNotFoundError with custom httpStatus 404', () => {
      const guard = createGuard({ guard: { httpStatus: 404 } });
      const ctx = createMockContext();
      try {
        guard.canActivate(ctx);
        fail('Expected TenantNotFoundError');
      } catch (e) {
        expect(e).toBeInstanceOf(TenantNotFoundError);
        expect((e as TenantNotFoundError).getStatus()).toBe(404);
      }
    });

    it('should throw Error for invalid httpStatus in guard config', () => {
      const guard = createGuard({ guard: { httpStatus: 200 } });
      const ctx = createMockContext();
      expect(() => guard.canActivate(ctx)).toThrow(/Invalid HTTP status code 200/);
    });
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

