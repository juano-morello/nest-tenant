import { PoolClient } from 'pg';
import { TenantIsolationStrategy } from './strategy.interface';
import { TenantSessionError } from '../errors/tenant-session.error';

/** Only lowercase alphanumeric and underscores are allowed in schema names. */
const SAFE_SCHEMA_NAME_REGEX = /^[a-z0-9_]+$/;

export interface SchemaStrategyOptions {
  /**
   * Template for generating schema names from tenant IDs.
   * Use `{{tenantId}}` as the placeholder.
   * Default: `'tenant_{{tenantId}}'`
   */
  nameTemplate?: string;

  /**
   * If `true`, automatically create the schema when it does not exist.
   * Default: `false`
   */
  autoCreate?: boolean;

  /**
   * Shared schema appended to the search path (e.g. for shared lookup tables).
   * Default: `'public'`
   */
  sharedSchema?: string;
}

/**
 * Schema-per-Tenant isolation strategy.
 *
 * Each tenant's data lives in a dedicated PostgreSQL schema.
 * Isolation is achieved by setting the connection's `search_path`:
 * ```sql
 * SET search_path = 'tenant_alpha', 'public'
 * ```
 */
export class SchemaStrategy implements TenantIsolationStrategy {
  readonly name = 'schema';

  private readonly nameTemplate: string;
  private readonly autoCreate: boolean;
  private readonly sharedSchema: string;

  constructor(options?: SchemaStrategyOptions) {
    this.nameTemplate = options?.nameTemplate ?? 'tenant_{{tenantId}}';
    this.autoCreate = options?.autoCreate ?? false;
    this.sharedSchema = options?.sharedSchema ?? 'public';
  }

  async applyIsolation(client: PoolClient, tenantId: string): Promise<void> {
    const schemaName = this.resolveSchemaName(tenantId);

    this.validateSchemaName(schemaName, tenantId);

    if (this.autoCreate) {
      await this.ensureSchemaExists(client, schemaName);
    }

    await this.setSearchPath(client, schemaName);
  }

  /**
   * Resolve the schema name from the tenant ID using the configured template.
   */
  private resolveSchemaName(tenantId: string): string {
    return this.nameTemplate.replace('{{tenantId}}', tenantId);
  }

  /**
   * Validate that the resolved schema name contains only safe characters.
   * Throws {@link TenantSessionError} if the name is invalid.
   */
  private validateSchemaName(schemaName: string, tenantId: string): void {
    if (!SAFE_SCHEMA_NAME_REGEX.test(schemaName)) {
      throw new TenantSessionError(
        `schema:${schemaName}`,
        new Error(
          `Invalid schema name '${schemaName}' derived from tenant ID '${tenantId}'. ` +
            `Schema names must match [a-z0-9_].`,
        ),
      );
    }
  }

  /**
   * Create the schema if it does not already exist.
   * Uses a safe identifier (already validated against [a-z0-9_]).
   */
  private async ensureSchemaExists(
    client: PoolClient,
    schemaName: string,
  ): Promise<void> {
    try {
      // schemaName is already validated to contain only [a-z0-9_]
      // so it is safe to interpolate into the DDL statement.
      await client.query(
        `CREATE SCHEMA IF NOT EXISTS "${schemaName}"`,
      );
    } catch (error) {
      throw new TenantSessionError(
        `schema:${schemaName}`,
        error instanceof Error ? error : new Error(String(error)),
        `Failed to auto-create schema '${schemaName}'.`,
      );
    }
  }

  /**
   * Set the search_path for the current transaction.
   * Uses identifier quoting for safety (names already validated).
   */
  private async setSearchPath(
    client: PoolClient,
    schemaName: string,
  ): Promise<void> {
    try {
      // Both schemaName and sharedSchema are validated/controlled values.
      // Using quoted identifiers for defense-in-depth.
      await client.query(
        `SET search_path = "${schemaName}", "${this.sharedSchema}"`,
      );
    } catch (error) {
      throw new TenantSessionError(
        `schema:${schemaName}`,
        error instanceof Error ? error : new Error(String(error)),
        `Failed to set search_path to '${schemaName}'.`,
      );
    }
  }
}

