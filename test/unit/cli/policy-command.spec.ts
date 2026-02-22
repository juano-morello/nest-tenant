import * as fs from 'fs/promises';
import * as path from 'path';
import {
  parseConfigFile,
  generatePoliciesFromConfig,
  PolicyConfig,
  runPolicyCommand,
} from '../../../src/cli/commands/policy.command';

jest.mock('fs/promises');

const mockFs = fs as jest.Mocked<typeof fs>;

describe('Policy Command', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('parseConfigFile', () => {
    it('should parse a YAML config file', async () => {
      const yamlContent = `
sessionVariable: app.current_tenant
tables:
  - name: orders
    tenantColumn: tenant_id
    role: app_user
  - name: config
    tenantColumn: tenant_id
    role: app_user
    allowGlobalRows: true
`;
      mockFs.readFile.mockResolvedValue(yamlContent);

      const config = await parseConfigFile('test.yml');
      expect(config.sessionVariable).toBe('app.current_tenant');
      expect(config.tables).toHaveLength(2);
      expect(config.tables[0].name).toBe('orders');
      expect(config.tables[1].allowGlobalRows).toBe(true);
    });

    it('should parse a JSON config file', async () => {
      const jsonContent = JSON.stringify({
        sessionVariable: 'app.current_tenant',
        tables: [
          { name: 'orders', tenantColumn: 'tenant_id', role: 'app_user' },
        ],
      });
      mockFs.readFile.mockResolvedValue(jsonContent);

      const config = await parseConfigFile('test.json');
      expect(config.sessionVariable).toBe('app.current_tenant');
      expect(config.tables).toHaveLength(1);
    });

    it('should throw if sessionVariable is missing', async () => {
      mockFs.readFile.mockResolvedValue('tables:\n  - name: orders\n    tenantColumn: tenant_id');
      await expect(parseConfigFile('test.yml')).rejects.toThrow('sessionVariable');
    });

    it('should throw if tables array is empty', async () => {
      mockFs.readFile.mockResolvedValue('sessionVariable: app.current_tenant\ntables: []');
      await expect(parseConfigFile('test.yml')).rejects.toThrow('tables');
    });

    it('should throw if a table is missing name', async () => {
      mockFs.readFile.mockResolvedValue(
        'sessionVariable: app.current_tenant\ntables:\n  - tenantColumn: tenant_id',
      );
      await expect(parseConfigFile('test.yml')).rejects.toThrow('name');
    });

    it('should throw if a table is missing tenantColumn', async () => {
      mockFs.readFile.mockResolvedValue(
        'sessionVariable: app.current_tenant\ntables:\n  - name: orders',
      );
      await expect(parseConfigFile('test.yml')).rejects.toThrow('tenantColumn');
    });
  });

  describe('generatePoliciesFromConfig', () => {
    it('should generate SQL using PolicyBuilder', () => {
      const config: PolicyConfig = {
        sessionVariable: 'app.current_tenant',
        tables: [
          { name: 'orders', tenantColumn: 'tenant_id', role: 'app_user' },
        ],
      };

      const sql = generatePoliciesFromConfig(config);
      expect(sql.length).toBeGreaterThan(0);
      expect(sql.some((s) => s.includes('ENABLE ROW LEVEL SECURITY'))).toBe(true);
      expect(sql.some((s) => s.includes('CREATE POLICY'))).toBe(true);
      expect(sql.some((s) => s.includes('orders'))).toBe(true);
      expect(sql.some((s) => s.includes('app_user'))).toBe(true);
    });

    it('should handle allowGlobalRows', () => {
      const config: PolicyConfig = {
        sessionVariable: 'app.current_tenant',
        tables: [
          {
            name: 'config',
            tenantColumn: 'tenant_id',
            role: 'app_user',
            allowGlobalRows: true,
          },
        ],
      };

      const sql = generatePoliciesFromConfig(config);
      expect(sql.some((s) => s.includes('IS NULL'))).toBe(true);
    });

    it('should handle multiple tables', () => {
      const config: PolicyConfig = {
        sessionVariable: 'app.current_tenant',
        tables: [
          { name: 'orders', tenantColumn: 'tenant_id', role: 'app_user' },
          { name: 'products', tenantColumn: 'tenant_id', role: 'app_user' },
        ],
      };

      const sql = generatePoliciesFromConfig(config);
      expect(sql.some((s) => s.includes('orders'))).toBe(true);
      expect(sql.some((s) => s.includes('products'))).toBe(true);
    });

    it('should work without role specified', () => {
      const config: PolicyConfig = {
        sessionVariable: 'app.current_tenant',
        tables: [{ name: 'orders', tenantColumn: 'tenant_id' }],
      };

      const sql = generatePoliciesFromConfig(config);
      expect(sql.length).toBeGreaterThan(0);
      // Without role, should default to PUBLIC
      expect(sql.some((s) => s.includes('PUBLIC'))).toBe(true);
    });
  });

  describe('runPolicyCommand', () => {
    const originalCwd = process.cwd;

    beforeEach(() => {
      process.cwd = jest.fn().mockReturnValue('/test/project');
      mockFs.mkdir.mockResolvedValue(undefined);
      mockFs.writeFile.mockResolvedValue(undefined);
    });

    afterEach(() => {
      process.cwd = originalCwd;
    });

    it('should generate a migration file from config', async () => {
      const yamlContent = `
sessionVariable: app.current_tenant
tables:
  - name: orders
    tenantColumn: tenant_id
    role: app_user
`;
      mockFs.readFile.mockResolvedValue(yamlContent);

      await runPolicyCommand('test.yml');

      expect(mockFs.mkdir).toHaveBeenCalledWith(
        path.join('/test/project', 'migrations'),
        { recursive: true },
      );
      expect(mockFs.writeFile).toHaveBeenCalled();
      const writeCall = mockFs.writeFile.mock.calls[0];
      const filePath = writeCall[0] as string;
      expect(filePath).toMatch(/_generated_policies\.sql$/);
      const content = writeCall[1] as string;
      expect(content).toContain('CREATE POLICY');
      expect(content).toContain('orders');
    });
  });
});

