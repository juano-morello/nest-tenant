import { PolicyDefinition } from './policy';

/**
 * Converts PolicyDefinition models to PostgreSQL SQL strings.
 * Generates ALTER TABLE (ENABLE/FORCE RLS) and CREATE POLICY statements.
 */
export class SqlGenerator {
  /**
   * Generate all SQL statements for a single policy definition.
   * Order: ENABLE RLS → FORCE RLS → CREATE POLICY
   */
  static generate(policy: PolicyDefinition): string[] {
    const statements: string[] = [];
    const enableRls = policy.enableRls !== false;

    if (enableRls) {
      statements.push(
        `ALTER TABLE ${policy.table} ENABLE ROW LEVEL SECURITY;`,
      );
      statements.push(
        `ALTER TABLE ${policy.table} FORCE ROW LEVEL SECURITY;`,
      );
    }

    statements.push(SqlGenerator.createPolicyStatement(policy));

    return statements;
  }

  /**
   * Generate all SQL statements for multiple policy definitions.
   * Deduplicates ENABLE/FORCE RLS statements per table.
   */
  static generateAll(policies: PolicyDefinition[]): string[] {
    const statements: string[] = [];
    const enabledTables = new Set<string>();

    for (const policy of policies) {
      const enableRls = policy.enableRls !== false;

      if (enableRls && !enabledTables.has(policy.table)) {
        statements.push(
          `ALTER TABLE ${policy.table} ENABLE ROW LEVEL SECURITY;`,
        );
        statements.push(
          `ALTER TABLE ${policy.table} FORCE ROW LEVEL SECURITY;`,
        );
        enabledTables.add(policy.table);
      }

      statements.push(SqlGenerator.createPolicyStatement(policy));
    }

    return statements;
  }

  private static createPolicyStatement(policy: PolicyDefinition): string {
    const name = policy.name ?? `${policy.table}_tenant_isolation`;
    const command = policy.command ?? 'ALL';
    const roles =
      policy.roles && policy.roles.length > 0
        ? policy.roles.join(', ')
        : 'PUBLIC';

    let sql = `CREATE POLICY ${name} ON ${policy.table}`;
    sql += `\n  FOR ${command}`;
    sql += `\n  TO ${roles}`;
    sql += `\n  USING (${policy.using})`;

    if (policy.withCheck) {
      sql += `\n  WITH CHECK (${policy.withCheck})`;
    }

    sql += ';';

    return sql;
  }
}

