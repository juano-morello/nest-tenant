import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { TENANT_RESOLVER } from '../constants';
import { TenantResolver } from '../interfaces/tenant-resolver.interface';
import { TenantRequest } from '../interfaces/tenant-request.interface';
import {
  TENANT_RESOLVED,
  TENANT_ERROR,
  TenantResolvedEvent,
  TenantErrorEvent,
} from '../events/tenant.events';
import { TenantStore, TenantStoreData } from './tenant-store';

/**
 * NestJS middleware that resolves the tenant from each incoming request
 * and enters an AsyncLocalStorage context via TenantStore.run().
 *
 * CRITICAL: next() is called INSIDE store.run() so that all downstream
 * handlers, guards, interceptors, and services see the tenant context.
 */
@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  constructor(
    @Inject(TENANT_RESOLVER)
    private readonly resolver: TenantResolver,
    private readonly store: TenantStore,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async use(req: Request, _res: Response, next: NextFunction): Promise<void> {
    const requestId = randomUUID();
    let tenantId: string | null = null;

    try {
      // Express Request satisfies TenantRequest structurally; cast via unknown
      // to bridge the nominal type boundary.
      tenantId = await this.resolver.resolve(req as unknown as TenantRequest);
    } catch (error) {
      // Emit error event but don't block the request — let the guard decide
      this.eventEmitter.emit(TENANT_ERROR, {
        error: error instanceof Error ? error : new Error(String(error)),
        requestId,
        timestamp: new Date(),
      } satisfies TenantErrorEvent);
    }

    // Set req['__tenantId'] for @CurrentTenant() decorator
    if (tenantId !== null) {
      (req as unknown as Record<string, unknown>)['__tenantId'] = tenantId;

      // Emit resolved event
      this.eventEmitter.emit(TENANT_RESOLVED, {
        tenantId,
        resolver: this.resolver.constructor.name,
        requestId,
        timestamp: new Date(),
      } satisfies TenantResolvedEvent);
    }

    const storeData: TenantStoreData = {
      tenantId,
      bypassRLS: false,
      requestId,
    };

    // CRITICAL: next() must be called INSIDE store.run() for ALS propagation
    this.store.run(storeData, () => {
      next();
    });
  }
}

