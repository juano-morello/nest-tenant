import { Inject, Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { TENANT_MODULE_OPTIONS, DEFAULT_SESSION_VARIABLE } from '../constants';
import { TenantModuleOptions } from '../interfaces/tenant-module-options.interface';
import { TenantSessionError } from '../errors/tenant-session.error';

const SESSION_VARIABLE_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*$/;

@Injectable()
export class SessionManager {
  readonly sessionVariable: string;

  constructor(
    @Inject(TENANT_MODULE_OPTIONS) options: TenantModuleOptions,
  ) {
    this.sessionVariable =
      options.database.sessionVariable ?? DEFAULT_SESSION_VARIABLE;

    if (!SESSION_VARIABLE_REGEX.test(this.sessionVariable)) {
      throw new Error(
        `Invalid session variable '${this.sessionVariable}'. ` +
          `Must be in 'namespace.name' format (e.g., 'app.current_tenant').`,
      );
    }
  }

  async setTenant(client: PoolClient, tenantId: string): Promise<void> {
    if (!tenantId || !tenantId.trim()) {
      throw new TenantSessionError(
        this.sessionVariable,
        new Error('Tenant ID must not be empty or whitespace-only'),
      );
    }

    try {
      await client.query('SELECT set_config($1, $2, true)', [
        this.sessionVariable,
        tenantId,
      ]);
    } catch (error) {
      throw new TenantSessionError(this.sessionVariable, error as Error);
    }
  }
}

