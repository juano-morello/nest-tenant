import { Type } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { TenantResolver } from '../interfaces/tenant-resolver.interface';
import { TenantRequest } from '../interfaces/tenant-request.interface';
import {
  ResolverConfig,
  TenantResolverFn,
} from '../interfaces/tenant-module-options.interface';
import { HeaderResolver } from './header.resolver';
import { JwtResolver } from './jwt.resolver';
import { SubdomainResolver } from './subdomain.resolver';

/**
 * Wraps a plain `TenantResolverFn` function into the `TenantResolver` interface.
 */
class FunctionResolverAdapter implements TenantResolver {
  constructor(private readonly fn: TenantResolverFn) {}

  resolve(request: TenantRequest): string | null | Promise<string | null> {
    return this.fn(request);
  }
}

/**
 * Creates concrete `TenantResolver` instances from a `ResolverConfig` union.
 *
 * - `'header'`    → `HeaderResolver`
 * - `'jwt'`       → `JwtResolver`
 * - `'subdomain'` → `SubdomainResolver`
 * - `'custom'` (function) → `FunctionResolverAdapter`
 * - `'custom'` (class)    → resolved from NestJS DI via `ModuleRef`
 */
export class ResolverFactory {
  static create(
    config: ResolverConfig,
    moduleRef?: ModuleRef,
  ): TenantResolver {
    switch (config.type) {
      case 'header':
        return new HeaderResolver(config);

      case 'jwt':
        return new JwtResolver(config);

      case 'subdomain':
        return new SubdomainResolver(config);

      case 'custom': {
        const { resolver } = config;

        if (typeof resolver === 'function' && !isClass(resolver)) {
          return new FunctionResolverAdapter(resolver as TenantResolverFn);
        }

        // Class-based custom resolver — requires ModuleRef for DI
        if (!moduleRef) {
          throw new Error(
            'Class-based custom resolvers require ModuleRef. ' +
              'Use TenantModule.forRootAsync() to enable dependency injection.',
          );
        }

        return moduleRef.get(resolver as Type<TenantResolver>, { strict: false });
      }

      default: {
        const exhaustiveCheck: never = config;
        throw new Error(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          `Unknown resolver type: ${(exhaustiveCheck as any).type}`,
        );
      }
    }
  }
}

/**
 * Heuristic to distinguish a class-based TenantResolver from a plain function.
 * Checks if the function's prototype has a `resolve` method — this is
 * minification-safe (unlike `fn.toString().startsWith('class ')`).
 */
// eslint-disable-next-line @typescript-eslint/ban-types
function isClass(fn: Function): boolean {
  return (
    typeof fn === 'function' &&
    fn.prototype != null &&
    typeof fn.prototype.resolve === 'function'
  );
}

