import { Inject, Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TENANT_MODULE_OPTIONS } from '../constants';
import { TenantModuleOptions } from '../interfaces/tenant-module-options.interface';
import {
  TENANT_BYPASS,
  TenantBypassEvent,
} from '../events/tenant.events';
import { TenantStore } from '../context/tenant-store';

@Injectable()
export class BypassService {
  constructor(
    @Inject(TENANT_MODULE_OPTIONS)
    private readonly options: TenantModuleOptions,
    private readonly store: TenantStore,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getConnection(): Promise<PoolClient> {
    if (!this.store.isBypassActive()) {
      throw new Error(
        'Cannot get bypass connection without @BypassRLS() decorator. ' +
          'Decorate your controller method with @BypassRLS() to use bypass connections.',
      );
    }

    const client = await this.options.database.pool.connect();

    const auditEnabled = this.options.bypass?.auditEnabled !== false;
    if (auditEnabled) {
      const event: TenantBypassEvent = {
        tenantId: this.store.getIdOrNull(),
        method: 'unknown',
        className: 'unknown',
        requestId: this.store.getRequestId(),
        timestamp: new Date(),
      };
      this.eventEmitter.emit(TENANT_BYPASS, event);
    }

    return client;
  }
}

