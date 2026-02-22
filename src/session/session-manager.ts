import { Inject, Injectable } from '@nestjs/common';
import { PoolClient } from 'pg';
import { TENANT_MODULE_OPTIONS, DEFAULT_SESSION_VARIABLE } from '../constants';
import { TenantModuleOptions } from '../interfaces/tenant-module-options.interface';
import { TenantSessionError } from '../errors/tenant-session.error';

const SESSION_VARIABLE_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*$/;
const DEFAULT_MAX_TENANT_ID_LENGTH = 256;

@Injectable()
export class SessionManager {
  readonly sessionVariable: string;
  private readonly maxTenantIdLength: number;
  private readonly tenantIdValidator?: (tenantId: string) => boolean;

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

    this.maxTenantIdLength =
      options.database.maxTenantIdLength ?? DEFAULT_MAX_TENANT_ID_LENGTH;

    if (this.maxTenantIdLength <= 0) {
      throw new Error(
        `maxTenantIdLength must be greater than 0, received ${this.maxTenantIdLength}.`,
      );
    }

    this.tenantIdValidator = options.database.tenantIdValidator;
  }

  async setTenant(client: PoolClient, tenantId: string): Promise<void> {
    if (!tenantId || !tenantId.trim()) {
      throw new TenantSessionError(
        this.sessionVariable,
        new Error('Tenant ID must not be empty or whitespace-only'),
      );
    }

    if (tenantId.length > this.maxTenantIdLength) {
      throw new TenantSessionError(
        this.sessionVariable,
        new Error(
          `Tenant ID length ${tenantId.length} exceeds maximum allowed length of ${this.maxTenantIdLength}.`,
        ),
      );
    }

    if (this.tenantIdValidator) {
      try {
        const isValid = this.tenantIdValidator(tenantId);
        if (!isValid) {
          throw new TenantSessionError(
            this.sessionVariable,
            new Error(
              `Tenant ID '${tenantId}' failed custom validation.`,
            ),
          );
        }
      } catch (error) {
        if (error instanceof TenantSessionError) {
          throw error;
        }
        throw new TenantSessionError(
          this.sessionVariable,
          error instanceof Error
            ? error
            : new Error(String(error)),
        );
      }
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

