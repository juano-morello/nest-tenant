import { Inject, Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { TENANT_MODULE_OPTIONS } from '../constants';
import { TenantModuleOptions } from '../interfaces/tenant-module-options.interface';
import { TenantStore } from '../context/tenant-store';

@Injectable()
export class BypassService {
  constructor(
    @Inject(TENANT_MODULE_OPTIONS)
    private readonly options: TenantModuleOptions,
    private readonly store: TenantStore,
  ) {}

  async getConnection(): Promise<PoolClient> {
    if (!this.store.isBypassActive()) {
      throw new Error(
        'Cannot get bypass connection without @BypassRLS() decorator. ' +
          'Decorate your controller method with @BypassRLS() to use bypass connections.',
      );
    }

    return this.options.database.pool.connect();
  }

  /**
   * Execute a callback with a bypass connection that is automatically released.
   * Guarantees the connection is returned to the pool even if the callback throws.
   *
   * Prefer this over `getConnection()` to avoid connection leaks.
   */
  async withBypassConnection<T>(
    callback: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.getConnection();
    try {
      return await callback(client);
    } finally {
      client.release();
    }
  }
}

