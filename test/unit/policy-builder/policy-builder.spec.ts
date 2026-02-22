import * as fs from 'fs';
import {
  PolicyBuilder,
  SqlGenerator,
  validateIdentifier,
  validateSessionVariable,
  detectDuplicatePolicyNames,
} from '../../../src/policy-builder';
import type { PolicyDefinition } from '../../../src/policy-builder';

jest.mock('fs');

describe('PolicyBuilder', () => {
  describe('sessionVariable()', () => {
    it('should create a PolicyBuilder with a valid session variable', () => {
      const builder = PolicyBuilder.sessionVariable('app.current_tenant');
      expect(builder).toBeInstanceOf(PolicyBuilder);
    });

    it('should throw on empty session variable', () => {
      expect(() => PolicyBuilder.sessionVariable('')).toThrow(
        'Session variable must not be empty',
      );
    });

    it('should throw on invalid session variable format', () => {
      expect(() => PolicyBuilder.sessionVariable('no_dot')).toThrow(
        'Expected format: "namespace.name"',
      );
    });

    it('should throw on session variable with invalid characters', () => {
      expect(() => PolicyBuilder.sessionVariable('app.current-tenant')).toThrow(
        'SQL identifiers must match',
      );
    });
  });

  describe('simple tenant policy', () => {
    it('should generate correct SQL for a basic tenant isolation policy', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .tenantColumn('tenant_id')
        .forRole('app_user')
        .build()
        .toSQL();

      expect(sql).toHaveLength(3);
      expect(sql[0]).toBe('ALTER TABLE orders ENABLE ROW LEVEL SECURITY;');
      expect(sql[1]).toBe('ALTER TABLE orders FORCE ROW LEVEL SECURITY;');
      expect(sql[2]).toContain('CREATE POLICY orders_tenant_isolation ON orders');
      expect(sql[2]).toContain('FOR ALL');
      expect(sql[2]).toContain('TO app_user');
      expect(sql[2]).toContain("USING (tenant_id = current_setting('app.current_tenant'))");
      expect(sql[2]).toContain("WITH CHECK (tenant_id = current_setting('app.current_tenant'))");
    });

    it('should use default tenant_id column when not specified', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .forRole('app_user')
        .build()
        .toSQL();

      expect(sql[2]).toContain("USING (tenant_id = current_setting('app.current_tenant'))");
    });

    it('should use PUBLIC role when no role specified', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .tenantColumn('tenant_id')
        .build()
        .toSQL();

      expect(sql[2]).toContain('TO PUBLIC');
    });
  });

  describe('global rows policy', () => {
    it('should include OR tenant_id IS NULL in USING clause', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('config')
        .tenantColumn('tenant_id')
        .allowGlobalRows()
        .forRole('app_user')
        .build()
        .toSQL();

      expect(sql[2]).toContain(
        "USING (tenant_id = current_setting('app.current_tenant') OR tenant_id IS NULL)",
      );
      // WITH CHECK should NOT include OR IS NULL (inserts must specify tenant)
      expect(sql[2]).toContain(
        "WITH CHECK (tenant_id = current_setting('app.current_tenant'))",
      );
    });
  });

  describe('admin bypass policy', () => {
    it('should generate a permissive policy for admin role', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('audit_logs')
        .tenantColumn('tenant_id')
        .adminRole('admin_user')
        .forRole('app_user')
        .build()
        .toSQL();

      // Should have: ENABLE RLS, FORCE RLS, main policy, admin bypass policy
      expect(sql).toHaveLength(4);
      expect(sql[3]).toContain('CREATE POLICY audit_logs_admin_bypass_admin_user ON audit_logs');
      expect(sql[3]).toContain('USING (true)');
      expect(sql[3]).toContain('TO admin_user');
    });
  });

  describe('custom expressions', () => {
    it('should preserve custom USING expression verbatim', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .customUsing("org_id = current_setting('app.current_org')::uuid")
        .build()
        .toSQL();

      expect(sql[2]).toContain("USING (org_id = current_setting('app.current_org')::uuid)");
    });

    it('should preserve custom WITH CHECK expression verbatim', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .tenantColumn('tenant_id')
        .customWithCheck('tenant_id IS NOT NULL')
        .build()
        .toSQL();

      expect(sql[2]).toContain('WITH CHECK (tenant_id IS NOT NULL)');
    });
  });

  describe('command scope', () => {
    it('should set command to SELECT', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .tenantColumn('tenant_id')
        .command('SELECT')
        .build()
        .toSQL();

      expect(sql[2]).toContain('FOR SELECT');
    });
  });

  describe('validation errors', () => {
    it('should throw on invalid table name', () => {
      expect(() =>
        PolicyBuilder.sessionVariable('app.current_tenant').table('drop table;--'),
      ).toThrow('Invalid table name');
    });

    it('should throw on invalid column name', () => {
      expect(() =>
        PolicyBuilder.sessionVariable('app.current_tenant')
          .table('orders')
          .tenantColumn('1invalid'),
      ).toThrow('Invalid column name');
    });

    it('should throw on invalid role name', () => {
      expect(() =>
        PolicyBuilder.sessionVariable('app.current_tenant')
          .table('orders')
          .forRole('role; DROP TABLE'),
      ).toThrow('Invalid role name');
    });

    it('should throw on invalid policy name', () => {
      expect(() =>
        PolicyBuilder.sessionVariable('app.current_tenant')
          .table('orders')
          .policyName('123bad'),
      ).toThrow('Invalid policy name');
    });

    it('should throw on empty table name', () => {
      expect(() =>
        PolicyBuilder.sessionVariable('app.current_tenant').table(''),
      ).toThrow('table name must not be empty');
    });
  });

  describe('duplicate policy names', () => {
    it('should throw when two tables produce the same policy name', () => {
      expect(() =>
        PolicyBuilder.sessionVariable('app.current_tenant')
          .table('orders')
          .policyName('shared_policy')
          .build()
          .table('products')
          .policyName('shared_policy')
          .build()
          .toSQL(),
      ).toThrow('Duplicate policy name "shared_policy"');
    });

    it('should not throw when policy names are unique', () => {
      expect(() =>
        PolicyBuilder.sessionVariable('app.current_tenant')
          .table('orders')
          .build()
          .table('products')
          .build()
          .toSQL(),
      ).not.toThrow();
    });
  });

  describe('SQL statement order', () => {
    it('should output ENABLE RLS → FORCE RLS → CREATE POLICY', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .tenantColumn('tenant_id')
        .build()
        .toSQL();

      expect(sql[0]).toMatch(/^ALTER TABLE orders ENABLE ROW LEVEL SECURITY;$/);
      expect(sql[1]).toMatch(/^ALTER TABLE orders FORCE ROW LEVEL SECURITY;$/);
      expect(sql[2]).toMatch(/^CREATE POLICY/);
    });
  });

  describe('multiple tables in one builder chain', () => {
    it('should generate policies for multiple tables', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .tenantColumn('tenant_id')
        .forRole('app_user')
        .build()
        .table('products')
        .tenantColumn('tenant_id')
        .forRole('app_user')
        .build()
        .toSQL();

      expect(sql).toHaveLength(6);
      expect(sql[0]).toContain('orders ENABLE');
      expect(sql[3]).toContain('products ENABLE');
    });

    it('should deduplicate ENABLE/FORCE RLS for same table', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .tenantColumn('tenant_id')
        .command('SELECT')
        .policyName('orders_select')
        .forRole('reader')
        .build()
        .table('orders')
        .tenantColumn('tenant_id')
        .command('INSERT')
        .policyName('orders_insert')
        .forRole('writer')
        .disableRlsStatements()
        .build()
        .toSQL();

      expect(sql).toHaveLength(4);
      const enableCount = sql.filter((s) => s.includes('ENABLE ROW LEVEL SECURITY')).length;
      expect(enableCount).toBe(1);
    });
  });

  describe('default values', () => {
    it('should default command to ALL', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .build()
        .toSQL();

      expect(sql[2]).toContain('FOR ALL');
    });

    it('should default enableRls to true', () => {
      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .build()
        .toSQL();

      expect(sql[0]).toContain('ENABLE ROW LEVEL SECURITY');
      expect(sql[1]).toContain('FORCE ROW LEVEL SECURITY');
    });
  });

  describe('toMigration()', () => {
    it('should write a file with all SQL statements and header', () => {
      const mockWriteFileSync = jest.spyOn(fs, 'writeFileSync').mockImplementation();

      PolicyBuilder.sessionVariable('app.current_tenant')
        .table('orders')
        .tenantColumn('tenant_id')
        .forRole('app_user')
        .build()
        .toMigration('001_setup_rls.sql');

      expect(mockWriteFileSync).toHaveBeenCalledTimes(1);
      const [filePath, content] = mockWriteFileSync.mock.calls[0];
      expect(filePath).toBe('001_setup_rls.sql');
      expect(content).toContain('-- Generated by @juanomorello/nest-tenant PolicyBuilder');
      expect(content).toContain('-- Date:');
      expect(content).toContain('ALTER TABLE orders ENABLE ROW LEVEL SECURITY;');
      expect(content).toContain('CREATE POLICY orders_tenant_isolation ON orders');

      mockWriteFileSync.mockRestore();
    });
  });

  describe('addRawPolicy()', () => {
    it('should accept a raw PolicyDefinition', () => {
      const raw: PolicyDefinition = {
        table: 'custom_table',
        name: 'custom_policy',
        using: 'true',
        command: 'SELECT',
      };

      const sql = PolicyBuilder.sessionVariable('app.current_tenant')
        .addRawPolicy(raw)
        .toSQL();

      expect(sql).toHaveLength(3);
      expect(sql[2]).toContain('CREATE POLICY custom_policy ON custom_table');
      expect(sql[2]).toContain('FOR SELECT');
      expect(sql[2]).toContain('USING (true)');
    });

    it('should validate raw policy identifiers', () => {
      expect(() =>
        PolicyBuilder.sessionVariable('app.current_tenant').addRawPolicy({
          table: 'invalid table',
          using: 'true',
        }),
      ).toThrow('Invalid table name');
    });
  });
});

describe('SchemaValidator', () => {
  describe('validateIdentifier()', () => {
    it('should accept valid identifiers', () => {
      expect(() => validateIdentifier('orders', 'test')).not.toThrow();
      expect(() => validateIdentifier('_private', 'test')).not.toThrow();
      expect(() => validateIdentifier('Table123', 'test')).not.toThrow();
    });

    it('should reject identifiers starting with numbers', () => {
      expect(() => validateIdentifier('123abc', 'test')).toThrow('Invalid test');
    });

    it('should reject identifiers with special characters', () => {
      expect(() => validateIdentifier('table-name', 'test')).toThrow('Invalid test');
      expect(() => validateIdentifier('table.name', 'test')).toThrow('Invalid test');
      expect(() => validateIdentifier("'; DROP TABLE", 'test')).toThrow('Invalid test');
    });

    it('should reject empty identifiers', () => {
      expect(() => validateIdentifier('', 'test')).toThrow('test must not be empty');
    });
  });

  describe('validateSessionVariable()', () => {
    it('should accept valid session variables', () => {
      expect(() => validateSessionVariable('app.current_tenant')).not.toThrow();
      expect(() => validateSessionVariable('my_app.tenant')).not.toThrow();
    });

    it('should reject session variables without dot', () => {
      expect(() => validateSessionVariable('nodot')).toThrow('Expected format: "namespace.name"');
    });

    it('should reject session variables with multiple dots', () => {
      expect(() => validateSessionVariable('a.b.c')).toThrow('Expected format: "namespace.name"');
    });
  });

  describe('detectDuplicatePolicyNames()', () => {
    it('should not throw for unique names', () => {
      expect(() =>
        detectDuplicatePolicyNames([
          { name: 'policy_a', table: 'orders' },
          { name: 'policy_b', table: 'products' },
        ]),
      ).not.toThrow();
    });

    it('should throw for duplicate names', () => {
      expect(() =>
        detectDuplicatePolicyNames([
          { name: 'same_name', table: 'orders' },
          { name: 'same_name', table: 'products' },
        ]),
      ).toThrow('Duplicate policy name "same_name"');
    });
  });
});

describe('SqlGenerator', () => {
  it('should generate ENABLE + FORCE + CREATE POLICY for a single policy', () => {
    const policy: PolicyDefinition = {
      table: 'orders',
      name: 'orders_rls',
      using: "tenant_id = current_setting('app.current_tenant')",
      withCheck: "tenant_id = current_setting('app.current_tenant')",
      roles: ['app_user'],
      command: 'ALL',
    };

    const sql = SqlGenerator.generate(policy);
    expect(sql).toHaveLength(3);
    expect(sql[0]).toBe('ALTER TABLE orders ENABLE ROW LEVEL SECURITY;');
    expect(sql[1]).toBe('ALTER TABLE orders FORCE ROW LEVEL SECURITY;');
    expect(sql[2]).toContain('CREATE POLICY orders_rls ON orders');
  });

  it('should skip ENABLE/FORCE when enableRls is false', () => {
    const policy: PolicyDefinition = {
      table: 'orders',
      using: 'true',
      enableRls: false,
    };

    const sql = SqlGenerator.generate(policy);
    expect(sql).toHaveLength(1);
    expect(sql[0]).toContain('CREATE POLICY');
  });

  it('should use default policy name when not specified', () => {
    const policy: PolicyDefinition = { table: 'orders', using: 'true' };
    const sql = SqlGenerator.generate(policy);
    expect(sql[2]).toContain('orders_tenant_isolation');
  });

  it('should omit WITH CHECK when not specified', () => {
    const policy: PolicyDefinition = { table: 'orders', using: 'true' };
    const sql = SqlGenerator.generate(policy);
    expect(sql[2]).not.toContain('WITH CHECK');
  });

  describe('generateAll()', () => {
    it('should deduplicate ENABLE/FORCE for same table', () => {
      const policies: PolicyDefinition[] = [
        { table: 'orders', name: 'policy_a', using: 'true' },
        { table: 'orders', name: 'policy_b', using: 'false' },
      ];

      const sql = SqlGenerator.generateAll(policies);
      const enableCount = sql.filter((s) => s.includes('ENABLE ROW LEVEL SECURITY')).length;
      expect(enableCount).toBe(1);
    });
  });
});
