import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TENANT_MODULE_OPTIONS, PUBLIC_ROUTE_KEY } from '../constants';
import { TenantModuleOptions } from '../interfaces/tenant-module-options.interface';
import { TenantStore } from '../context/tenant-store';
import { TenantNotFoundError } from '../errors/tenant-not-found.error';

/**
 * Global guard that ensures a tenant context is present on non-public routes.
 *
 * When `guard.enabled: false` is set in module options, this guard is not
 * registered at all — a no-op guard is used instead (see `TenantModule.forRootAsync()`
 * and the conditional check in `TenantModule.forRoot()`).
 *
 * Check order:
 * 1. @PublicRoute() metadata (method or class level) → allow
 * 2. excludePaths from module options → allow
 * 3. TenantStore.hasTenant() → allow
 * 4. onMissingTenant policy: 'throw' (default) → TenantNotFoundError, 'skip' → allow
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TENANT_MODULE_OPTIONS)
    private readonly options: TenantModuleOptions,
    private readonly store: TenantStore,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    // 1. Check @PublicRoute() on handler or class
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      PUBLIC_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }

    // 2. Check excludePaths
    const excludePaths = this.options.guard?.excludePaths ?? [];
    if (excludePaths.length > 0) {
      const request = context.switchToHttp().getRequest();
      const url: string = request.url ?? request.path ?? '';
      // Strip query string for matching
      const path = url.split('?')[0];
      if (excludePaths.some((pattern) => this.matchesExcludePath(path, pattern))) {
        return true;
      }
    }

    // 3. Check if tenant is present
    if (this.store.hasTenant()) {
      return true;
    }

    // 4. Apply onMissingTenant policy
    const onMissingTenant = this.options.guard?.onMissingTenant ?? 'throw';
    if (onMissingTenant === 'skip') {
      return true;
    }

    throw new TenantNotFoundError(undefined, this.options.guard?.httpStatus);
  }

  /**
   * Matches a request path against an exclude pattern.
   * Supports exact strings, trailing wildcard `*` patterns, and RegExp.
   * Example: `/api/public/*` matches `/api/public/health` and `/api/public/docs/swagger`.
   * Example: `/^\/health$/` matches only `/health`.
   */
  private matchesExcludePath(path: string, pattern: string | RegExp): boolean {
    if (pattern instanceof RegExp) {
      return pattern.test(path);
    }
    if (pattern.endsWith('*')) {
      return path.startsWith(pattern.slice(0, -1));
    }
    return path === pattern;
  }
}

