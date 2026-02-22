import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TENANT_MODULE_OPTIONS, BYPASS_RLS_KEY } from '../constants';
import { TenantModuleOptions } from '../interfaces/tenant-module-options.interface';
import { TenantStore } from '../context/tenant-store';
import {
  TENANT_BYPASS,
  TenantBypassEvent,
} from '../events/tenant.events';

/**
 * Global interceptor that activates the RLS bypass flag when a handler
 * is decorated with `@BypassRLS()`.
 *
 * The bypass flag is set before the handler executes and is **always**
 * reset after the response completes (even on error) via `finalize()`.
 *
 * When `bypass.auditEnabled` is not explicitly `false`, a
 * `tenant.bypass` event is emitted for each bypass activation.
 */
@Injectable()
export class BypassRLSInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TENANT_MODULE_OPTIONS)
    private readonly options: TenantModuleOptions,
    private readonly store: TenantStore,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const isBypass = this.reflector.get<boolean>(
      BYPASS_RLS_KEY,
      context.getHandler(),
    );

    if (!isBypass) {
      return next.handle();
    }

    // Activate bypass in the AsyncLocalStorage context
    this.store.setBypass(true);

    // Store handler metadata so downstream services (e.g. BypassService) can read it
    const handler = context.getHandler();
    const cls = context.getClass();
    this.store.setBypassMetadata(handler.name, cls.name);

    // Emit audit event unless explicitly disabled
    const auditEnabled = this.options.bypass?.auditEnabled !== false;
    if (auditEnabled) {
      const event: TenantBypassEvent = {
        tenantId: this.store.getIdOrNull(),
        method: handler.name,
        className: cls.name,
        requestId: this.store.getRequestId(),
        timestamp: new Date(),
      };
      this.eventEmitter.emit(TENANT_BYPASS, event);
    }

    // Reset bypass flag after the handler completes (success or error)
    return next.handle().pipe(
      finalize(() => this.store.setBypass(false)),
    );
  }
}

