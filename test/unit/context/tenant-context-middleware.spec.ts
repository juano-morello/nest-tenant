import { TenantContextMiddleware } from '../../../src/context/tenant-context.middleware';
import { TenantStore } from '../../../src/context/tenant-store';
import { TenantResolver } from '../../../src/interfaces/tenant-resolver.interface';
import { TENANT_RESOLVED, TENANT_ERROR } from '../../../src/events/tenant.events';
import { Request, Response } from 'express';

describe('TenantContextMiddleware', () => {
  let middleware: TenantContextMiddleware;
  let store: TenantStore;
  let resolver: jest.Mocked<TenantResolver>;
  let emitter: { emit: jest.Mock };
  let req: Partial<Request>;
  let res: Partial<Response>;
  let next: jest.Mock;

  beforeEach(() => {
    store = new TenantStore();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver = { resolve: jest.fn() } as any;
    emitter = { emit: jest.fn() };
    req = { headers: {} };
    res = {};
    next = jest.fn();

    middleware = new TenantContextMiddleware(
      resolver,
      store,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      emitter as any,
    );
  });

  it('should resolve tenant and enter ALS context', async () => {
    resolver.resolve.mockResolvedValue('abc');

    // Capture store state when next() is called
    let capturedId: string | null = null;
    next.mockImplementation(() => {
      capturedId = store.getIdOrNull();
    });

    await middleware.use(req as Request, res as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(capturedId).toBe('abc');
  });

  it('should call next() with null tenantId when resolver returns null', async () => {
    resolver.resolve.mockResolvedValue(null);

    let capturedId: string | null = 'not-null';
    next.mockImplementation(() => {
      capturedId = store.getIdOrNull();
    });

    await middleware.use(req as Request, res as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(capturedId).toBeNull();
  });

  it('should call next() with null tenantId when resolver throws', async () => {
    resolver.resolve.mockRejectedValue(new Error('resolver boom'));

    let capturedId: string | null = 'not-null';
    next.mockImplementation(() => {
      capturedId = store.getIdOrNull();
    });

    await middleware.use(req as Request, res as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(capturedId).toBeNull();
  });

  it("should emit 'tenant.resolved' event on successful resolution", async () => {
    resolver.resolve.mockResolvedValue('abc');

    await middleware.use(req as Request, res as Response, next);

    expect(emitter.emit).toHaveBeenCalledWith(
      TENANT_RESOLVED,
      expect.objectContaining({ tenantId: 'abc' }),
    );
  });

  it("should emit 'tenant.error' event when resolver throws", async () => {
    const err = new Error('resolver boom');
    resolver.resolve.mockRejectedValue(err);

    await middleware.use(req as Request, res as Response, next);

    expect(emitter.emit).toHaveBeenCalledWith(
      TENANT_ERROR,
      expect.objectContaining({ error: err }),
    );
  });

  it("should not emit 'tenant.resolved' when tenantId is null", async () => {
    resolver.resolve.mockResolvedValue(null);

    await middleware.use(req as Request, res as Response, next);

    expect(emitter.emit).not.toHaveBeenCalledWith(
      TENANT_RESOLVED,
      expect.anything(),
    );
  });

  it('should handle async resolvers (Promise-returning)', async () => {
    // Simulate a slow async resolver
    resolver.resolve.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve('async-tenant'), 10)),
    );

    let capturedId: string | null = null;
    next.mockImplementation(() => {
      capturedId = store.getIdOrNull();
    });

    await middleware.use(req as Request, res as Response, next);

    expect(capturedId).toBe('async-tenant');
  });

  it('should generate unique requestId per invocation', async () => {
    resolver.resolve.mockResolvedValue('abc');

    const requestIds: string[] = [];
    next.mockImplementation(() => {
      requestIds.push(store.getRequestId());
    });

    await middleware.use(req as Request, res as Response, next);
    await middleware.use(req as Request, res as Response, next);

    expect(requestIds).toHaveLength(2);
    expect(requestIds[0]).not.toBe(requestIds[1]);
    // Both should be valid UUIDs (36 chars with dashes)
    for (const id of requestIds) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    }
  });

  it("should set req['__tenantId'] for @CurrentTenant() decorator", async () => {
    resolver.resolve.mockResolvedValue('tenant-xyz');

    await middleware.use(req as Request, res as Response, next);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((req as any)['__tenantId']).toBe('tenant-xyz');
  });
});
