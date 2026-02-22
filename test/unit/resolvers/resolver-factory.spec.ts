import { ResolverFactory } from '../../../src/resolvers/resolver.factory';
import { HeaderResolver } from '../../../src/resolvers/header.resolver';
import { JwtResolver } from '../../../src/resolvers/jwt.resolver';
import { SubdomainResolver } from '../../../src/resolvers/subdomain.resolver';
import { TenantResolver } from '../../../src/interfaces/tenant-resolver.interface';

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
    const fn = (req: Request) => 'tenant-from-fn';
    const resolver = ResolverFactory.create({ type: 'custom', resolver: fn });
    expect(resolver).toBeDefined();
    expect(typeof resolver.resolve).toBe('function');

    const result = resolver.resolve({} as Request);
    expect(result).toBe('tenant-from-fn');
  });

  it('should resolve class-based custom resolver from ModuleRef', () => {
    class MyResolver implements TenantResolver {
      resolve(_request: Request): string | null {
        return 'class-tenant';
      }
    }

    const mockInstance = new MyResolver();
    const mockModuleRef = {
      get: jest.fn().mockReturnValue(mockInstance),
    } as any;

    const resolver = ResolverFactory.create(
      { type: 'custom', resolver: MyResolver },
      mockModuleRef,
    );

    expect(resolver).toBe(mockInstance);
    expect(mockModuleRef.get).toHaveBeenCalledWith(MyResolver, { strict: false });
  });

  it('should throw for class-based custom resolver without ModuleRef', () => {
    class MyResolver implements TenantResolver {
      resolve(_request: Request): string | null {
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

  it('should throw for unknown resolver type', () => {
    const badConfig = { type: 'unknown' } as any;
    expect(() => ResolverFactory.create(badConfig)).toThrow(/Unknown resolver type/);
  });
});

