import 'reflect-metadata';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { ExecutionContext } from '@nestjs/common';
import { TenantNotFoundError } from '../../../src/errors/tenant-not-found.error';
import { CurrentTenant } from '../../../src/decorators/current-tenant.decorator';

/**
 * Helper to invoke a NestJS param decorator factory.
 * Extracts the factory fn registered by createParamDecorator and calls it.
 */
function getParamDecoratorFactory() {
  // Apply the decorator to a dummy class to retrieve the factory
  class Test {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    handler(@CurrentTenant() _tenantId: string) {}
  }

  const metadata = Reflect.getMetadata(ROUTE_ARGS_METADATA, Test, 'handler');
  // metadata is keyed by `paramtype:index` e.g. "custom:0"
  const key = Object.keys(metadata)[0];
  return metadata[key].factory;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createMockExecutionContext(request: Record<string, any>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => (() => {}),
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

describe('CurrentTenant decorator', () => {
  const factory = getParamDecoratorFactory();

  it("should return tenantId from req['__tenantId']", () => {
    const ctx = createMockExecutionContext({ __tenantId: 'tenant-abc' });
    const result = factory(undefined, ctx);
    expect(result).toBe('tenant-abc');
  });

  it('should throw TenantNotFoundError when __tenantId is not set', () => {
    const ctx = createMockExecutionContext({});
    expect(() => factory(undefined, ctx)).toThrow(TenantNotFoundError);
  });
});

