import { PoolClient } from 'pg';
import { SchemaStrategy } from '../../../src/strategies/schema.strategy';
import { TenantSessionError } from '../../../src/errors/tenant-session.error';
import { createMockPoolClient } from '../../test-utils/mock-factories';

describe('SchemaStrategy', () => {
  let mockClient: ReturnType<typeof createMockPoolClient>;

  beforeEach(() => {
    mockClient = createMockPoolClient();
  });

  it('should have name "schema"', () => {
    const strategy = new SchemaStrategy();
    expect(strategy.name).toBe('schema');
  });

  describe('SET search_path', () => {
    it('should set search_path with default template', async () => {
      const strategy = new SchemaStrategy();
      await strategy.applyIsolation(mockClient as unknown as PoolClient, 'alpha');

      expect(mockClient.query).toHaveBeenCalledWith(
        'SET search_path = "tenant_alpha", "public"',
      );
    });

    it('should use custom nameTemplate', async () => {
      const strategy = new SchemaStrategy({
        nameTemplate: 'org_{{tenantId}}',
      });
      await strategy.applyIsolation(mockClient as unknown as PoolClient, 'acme');

      expect(mockClient.query).toHaveBeenCalledWith(
        'SET search_path = "org_acme", "public"',
      );
    });

    it('should use custom sharedSchema', async () => {
      const strategy = new SchemaStrategy({
        sharedSchema: 'shared',
      });
      await strategy.applyIsolation(mockClient as unknown as PoolClient, 'alpha');

      expect(mockClient.query).toHaveBeenCalledWith(
        'SET search_path = "tenant_alpha", "shared"',
      );
    });
  });

  describe('schema name sanitization', () => {
    it('should accept valid schema names (lowercase alphanumeric + underscore)', async () => {
      const strategy = new SchemaStrategy();
      await expect(
        strategy.applyIsolation(mockClient as unknown as PoolClient, 'abc_123'),
      ).resolves.not.toThrow();
    });

    it('should reject schema names with uppercase letters', async () => {
      const strategy = new SchemaStrategy();
      await expect(
        strategy.applyIsolation(mockClient as unknown as PoolClient, 'ABC'),
      ).rejects.toThrow(TenantSessionError);
    });

    it('should reject schema names with special characters', async () => {
      const strategy = new SchemaStrategy();
      await expect(
        strategy.applyIsolation(mockClient as unknown as PoolClient, "'; DROP TABLE users; --"),
      ).rejects.toThrow(TenantSessionError);
    });

    it('should reject schema names with spaces', async () => {
      const strategy = new SchemaStrategy();
      await expect(
        strategy.applyIsolation(mockClient as unknown as PoolClient, 'tenant one'),
      ).rejects.toThrow(TenantSessionError);
    });

    it('should reject schema names with hyphens', async () => {
      const strategy = new SchemaStrategy();
      await expect(
        strategy.applyIsolation(mockClient as unknown as PoolClient, 'tenant-one'),
      ).rejects.toThrow(TenantSessionError);
    });

    it('should include tenant ID in error message', async () => {
      const strategy = new SchemaStrategy();
      await expect(
        strategy.applyIsolation(mockClient as unknown as PoolClient, 'BAD!'),
      ).rejects.toThrow(/BAD!/);
    });
  });

  describe('autoCreate', () => {
    it('should NOT create schema when autoCreate is false (default)', async () => {
      const strategy = new SchemaStrategy();
      await strategy.applyIsolation(mockClient as unknown as PoolClient, 'alpha');

      const createCalls = mockClient.query.mock.calls.filter(
        (call: unknown[]) =>
          typeof call[0] === 'string' && call[0].includes('CREATE SCHEMA'),
      );
      expect(createCalls).toHaveLength(0);
    });

    it('should create schema when autoCreate is true', async () => {
      const strategy = new SchemaStrategy({ autoCreate: true });
      await strategy.applyIsolation(mockClient as unknown as PoolClient, 'alpha');

      expect(mockClient.query).toHaveBeenCalledWith(
        'CREATE SCHEMA IF NOT EXISTS "tenant_alpha"',
      );
    });

    it('should create schema before setting search_path', async () => {
      const strategy = new SchemaStrategy({ autoCreate: true });
      await strategy.applyIsolation(mockClient as unknown as PoolClient, 'alpha');

      const calls = mockClient.query.mock.calls.map((c: unknown[]) => c[0]);
      const createIdx = calls.findIndex(
        (c: unknown) => typeof c === 'string' && c.includes('CREATE SCHEMA'),
      );
      const searchPathIdx = calls.findIndex(
        (c: unknown) => typeof c === 'string' && c.includes('SET search_path'),
      );
      expect(createIdx).toBeLessThan(searchPathIdx);
    });

    it('should wrap CREATE SCHEMA errors in TenantSessionError', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // CREATE SCHEMA fails on second call
        .mockRejectedValueOnce(new Error('permission denied'));

      // Need to reset so first call is CREATE SCHEMA
      mockClient.query.mockReset();
      mockClient.query
        .mockRejectedValueOnce(new Error('permission denied'));

      const strategy = new SchemaStrategy({ autoCreate: true });
      await expect(
        strategy.applyIsolation(mockClient as unknown as PoolClient, 'alpha'),
      ).rejects.toThrow(TenantSessionError);
    });
  });
});

