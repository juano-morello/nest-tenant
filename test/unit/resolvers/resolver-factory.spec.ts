import { ModuleRef } from '@nestjs/core';
import { ResolverFactory } from '../../../src/resolvers/resolver.factory';
import { HeaderResolver } from '../../../src/resolvers/header.resolver';
import { JwtResolver } from '../../../src/resolvers/jwt.resolver';
import { SubdomainResolver } from '../../../src/resolvers/subdomain.resolver';
import { TenantResolver } from '../../../src/interfaces/tenant-resolver.interface';
import { TenantRequest } from '../../../src/interfaces/tenant-request.interface';
import { ResolverConfig, CustomResolverConfig } from '../../../src/interfaces/tenant-module-options.interface';
import { createMockModuleRef } from '../../test-utils/mock-factories';

describe('ResolverFactory', () => {
  it('should create HeaderResolver for type "header"', () => {
    const resolver = ResolverFactory.create({ type: 'header' });
    expect(resolver).toBeInstanceOf(HeaderResolver);
  });

  it('should create JwtResolver for type "jwt"', () => {
    const resolver = ResolverFactory.create({ type: 'jwt' });
    expect(resolver).toBeInstanceOf(JwtResolver);
  });

  it('should create SubdomainResolver for type "subdomain"', () => {
    const resolver = ResolverFactory.create({ type: 'subdomain' });
    expect(resolver).toBeInstanceOf(SubdomainResolver);
  });

  it('should wrap a function resolver in FunctionResolverAdapter', () => {
    const fn = (_req: TenantRequest) => 'tenant-from-fn';
    const resolver = ResolverFactory.create({ type: 'custom', resolver: fn });
    expect(resolver).toBeDefined();
    expect(typeof resolver.resolve).toBe('function');

    const result = resolver.resolve({ headers: {} });
    expect(result).toBe('tenant-from-fn');
  });

  it('should resolve class-based custom resolver from ModuleRef', () => {
    class MyResolver implements TenantResolver {
      resolve(_request: TenantRequest): string | null {
        return 'class-tenant';
      }
    }

    const mockInstance = new MyResolver();
    const mockModuleRef = createMockModuleRef();
    mockModuleRef.get.mockReturnValue(mockInstance);

    const resolver = ResolverFactory.create(
      { type: 'custom', resolver: MyResolver },
      mockModuleRef as unknown as ModuleRef,
    );

    expect(resolver).toBe(mockInstance);
    expect(mockModuleRef.get).toHaveBeenCalledWith(MyResolver, { strict: false });
  });

  it('should throw for class-based custom resolver without ModuleRef', () => {
    class MyResolver implements TenantResolver {
      resolve(_request: TenantRequest): string | null {
        return null;
      }
    }

    expect(() =>
      ResolverFactory.create({ type: 'custom', resolver: MyResolver }),
    ).toThrow(/ModuleRef/);
    expect(() =>
      ResolverFactory.create({ type: 'custom', resolver: MyResolver }),
    ).toThrow(/forRootAsync/);
  });

  it('should detect a minified/transpiled class with resolve on prototype', () => {
    // Simulate a transpiled class: a plain function with `resolve` on its prototype
    function MinifiedResolver() {}
    MinifiedResolver.prototype.resolve = function (_request: TenantRequest) {
      return 'minified-tenant';
    };

    const mockInstance = { resolve: () => 'from-di' };
    const mockModuleRef = createMockModuleRef();
    mockModuleRef.get.mockReturnValue(mockInstance);

    const resolver = ResolverFactory.create(
      { type: 'custom', resolver: MinifiedResolver as unknown as CustomResolverConfig['resolver'] },
      mockModuleRef as unknown as ModuleRef,
    );

    // Should be treated as a class (resolved via ModuleRef), not a function
    expect(resolver).toBe(mockInstance);
    expect(mockModuleRef.get).toHaveBeenCalledWith(MinifiedResolver, { strict: false });
  });

  it('should treat a plain function without resolve on prototype as a function resolver', () => {
    const fn = (_req: TenantRequest) => 'plain-fn-tenant';
    const resolver = ResolverFactory.create({ type: 'custom', resolver: fn });
    expect(resolver.resolve({ headers: {} })).toBe('plain-fn-tenant');
  });

  it('should throw for unknown resolver type', () => {
    const badConfig = { type: 'unknown' } as unknown as ResolverConfig;
    expect(() => ResolverFactory.create(badConfig)).toThrow(/Unknown resolver type/);
  });
});

