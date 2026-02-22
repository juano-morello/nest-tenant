import * as fs from 'fs';
import { PolicyDefinition } from './policy';
import {
  validateIdentifier,
  validateSessionVariable,
  detectDuplicatePolicyNames,
} from './schema-validator';
import { SqlGenerator } from './sql-generator';

/**
 * Fluent builder for a single table's RLS policy.
 * Created via `PolicyBuilder.table()`. Call `.build()` to finalize
 * and return to the parent PolicyBuilder.
 */
export class TablePolicyBuilder {
  private _tenantColumn?: string;
  private _roles: string[] = [];
  private _adminRoles: string[] = [];
  private _allowGlobal = false;
  private _name?: string;
  private _command?: PolicyDefinition['command'];
  private _customUsing?: string;
  private _customWithCheck?: string;
  private _enableRls = true;

  constructor(
    private readonly parent: PolicyBuilder,
    private readonly tableName: string,
    private readonly sessionVar: string,
  ) {
    validateIdentifier(tableName, 'table name');
  }

  /** Set the tenant column name. Default expressions use this column. */
  tenantColumn(column: string): this {
    validateIdentifier(column, 'column name');
    this._tenantColumn = column;
    return this;
  }

  /** Add a role this policy applies to. */
  forRole(role: string): this {
    validateIdentifier(role, 'role name');
    this._roles.push(role);
    return this;
  }

  /** Add an admin role that bypasses RLS (permissive policy with TRUE). */
  adminRole(role: string): this {
    validateIdentifier(role, 'admin role name');
    this._adminRoles.push(role);
    return this;
  }

  /** Allow rows with NULL tenant column (global/shared rows). */
  allowGlobalRows(): this {
    this._allowGlobal = true;
    return this;
  }

  /** Override the auto-generated policy name. */
  policyName(name: string): this {
    validateIdentifier(name, 'policy name');
    this._name = name;
    return this;
  }

  /** Set the SQL command scope (ALL, SELECT, INSERT, UPDATE, DELETE). */
  command(cmd: PolicyDefinition['command']): this {
    this._command = cmd;
    return this;
  }

  /** Provide a custom USING expression (overrides auto-generation). */
  customUsing(expression: string): this {
    this._customUsing = expression;
    return this;
  }

  /** Provide a custom WITH CHECK expression (overrides auto-generation). */
  customWithCheck(expression: string): this {
    this._customWithCheck = expression;
    return this;
  }

  /** Disable ENABLE/FORCE RLS for this table (e.g., if already enabled). */
  disableRlsStatements(): this {
    this._enableRls = false;
    return this;
  }

  /**
   * Finalize this table's policy and return to the parent PolicyBuilder.
   * Generates PolicyDefinition(s) and adds them to the parent.
   */
  build(): PolicyBuilder {
    const policies = this.buildPolicies();
    for (const policy of policies) {
      this.parent['addPolicy'](policy);
    }
    return this.parent;
  }

  private buildPolicies(): PolicyDefinition[] {
    const policies: PolicyDefinition[] = [];
    const col = this._tenantColumn ?? 'tenant_id';

    // Build the USING expression
    const baseUsing =
      this._customUsing ??
      `${col} = current_setting('${this.sessionVar}')`;
    const usingExpr = this._allowGlobal
      ? `${baseUsing} OR ${col} IS NULL`
      : baseUsing;

    // Build the WITH CHECK expression
    const withCheck =
      this._customWithCheck ??
      `${col} = current_setting('${this.sessionVar}')`;

    // Main tenant policy
    const mainPolicy: PolicyDefinition = {
      table: this.tableName,
      name: this._name ?? `${this.tableName}_tenant_isolation`,
      using: usingExpr,
      withCheck,
      roles: this._roles.length > 0 ? [...this._roles] : undefined,
      enableRls: this._enableRls,
      command: this._command,
    };
    policies.push(mainPolicy);

    // Admin bypass policies (one per admin role)
    for (const adminRole of this._adminRoles) {
      policies.push({
        table: this.tableName,
        name: `${this.tableName}_admin_bypass_${adminRole}`,
        using: 'true',
        roles: [adminRole],
        enableRls: false, // RLS already enabled by main policy
        command: this._command,
      });
    }

    return policies;
  }
}


/**
 * Entry point for the PolicyBuilder fluent API.
 * Generates PostgreSQL RLS policy SQL from a declarative TypeScript description.
 *
 * @example
 * ```typescript
 * const sql = PolicyBuilder
 *   .sessionVariable('app.current_tenant')
 *   .table('orders')
 *     .tenantColumn('tenant_id')
 *     .forRole('app_user')
 *     .build()
 *   .toSQL();
 * ```
 */
export class PolicyBuilder {
  private readonly policies: PolicyDefinition[] = [];

  private constructor(private readonly sessionVar: string) {}

  /**
   * Create a new PolicyBuilder with the given PostgreSQL session variable.
   * @param variable - Session variable name (e.g., 'app.current_tenant').
   */
  static sessionVariable(variable: string): PolicyBuilder {
    validateSessionVariable(variable);
    return new PolicyBuilder(variable);
  }

  /**
   * Start building a policy for a specific table.
   * @param tableName - The table to apply RLS to.
   */
  table(tableName: string): TablePolicyBuilder {
    return new TablePolicyBuilder(this, tableName, this.sessionVar);
  }

  /**
   * Add a raw PolicyDefinition directly (advanced usage).
   */
  addRawPolicy(policy: PolicyDefinition): this {
    validateIdentifier(policy.table, 'table name');
    if (policy.name) {
      validateIdentifier(policy.name, 'policy name');
    }
    if (policy.roles) {
      for (const role of policy.roles) {
        validateIdentifier(role, 'role name');
      }
    }
    this.policies.push(policy);
    return this;
  }

  /**
   * Generate all SQL statements as an array of strings.
   * Order: ENABLE RLS → FORCE RLS → CREATE POLICY (per table, deduplicated).
   * @throws Error if duplicate policy names are detected.
   */
  toSQL(): string[] {
    this.validate();
    return SqlGenerator.generateAll(this.policies);
  }

  /**
   * Write all SQL statements to a migration file.
   * Includes a header comment with timestamp.
   * @param filePath - Path to the output SQL file.
   */
  toMigration(filePath: string): void {
    const statements = this.toSQL();
    const timestamp = new Date().toISOString();
    const header = `-- Generated by @juanomorello/nest-tenant PolicyBuilder\n-- Date: ${timestamp}\n\n`;
    const content = header + statements.join('\n\n') + '\n';
    fs.writeFileSync(filePath, content, 'utf-8');
  }

  /** @internal Called by TablePolicyBuilder.build() */
  private addPolicy(policy: PolicyDefinition): void {
    this.policies.push(policy);
  }

  private validate(): void {
    const namedPolicies = this.policies.map((p) => ({
      name: p.name ?? `${p.table}_tenant_isolation`,
      table: p.table,
    }));
    detectDuplicatePolicyNames(namedPolicies);
  }
}
