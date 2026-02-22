import { Pool } from 'pg';
import { getSuperuserPool } from './test-utils/postgres-container';
import { SchemaStrategy } from '../../src/strategies/schema.strategy';

describe('Schema-per-Tenant Isolation', () => {
  let superPool: Pool;

  beforeAll(async () => {
    superPool = getSuperuserPool();

    // Create tenant schemas with identical tables
    await superPool.query(`
      CREATE SCHEMA IF NOT EXISTS tenant_alpha;
      CREATE SCHEMA IF NOT EXISTS tenant_beta;

      CREATE TABLE IF NOT EXISTS tenant_alpha.items (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tenant_beta.items (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL
      );
    `);

    // Seed different data per schema
    await superPool.query(`
      INSERT INTO tenant_alpha.items (name) VALUES ('Alpha Item 1'), ('Alpha Item 2');
      INSERT INTO tenant_beta.items (name) VALUES ('Beta Item 1');
    `);
  });

  afterAll(async () => {
    // Clean up schemas created by tests
    await superPool.query(`
      DROP SCHEMA IF EXISTS tenant_alpha CASCADE;
      DROP SCHEMA IF EXISTS tenant_beta CASCADE;
      DROP SCHEMA IF EXISTS tenant_gamma CASCADE;
    `);
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function queryWithSchema(strategy: SchemaStrategy, tenantId: string, sql: string): Promise<any[]> {
    const client = await superPool.connect();
    try {
      await client.query('BEGIN');
      await strategy.applyIsolation(client, tenantId);
      const result = await client.query(sql);
      await client.query('COMMIT');
      return result.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  describe('data isolation between schemas', () => {
    const strategy = new SchemaStrategy();

    it('should return only alpha items when search_path is tenant_alpha', async () => {
      const rows = await queryWithSchema(strategy, 'alpha', 'SELECT * FROM items');
      expect(rows).toHaveLength(2);
      expect(rows.map((r: { name: string }) => r.name).sort()).toEqual([
        'Alpha Item 1',
        'Alpha Item 2',
      ]);
    });

    it('should return only beta items when search_path is tenant_beta', async () => {
      const rows = await queryWithSchema(strategy, 'beta', 'SELECT * FROM items');
      expect(rows).toHaveLength(1);
      expect(rows[0].name).toBe('Beta Item 1');
    });

    it('should not leak data between schemas on same connection', async () => {
      const client = await superPool.connect();
      try {
        await client.query('BEGIN');

        // First set to alpha
        await strategy.applyIsolation(client, 'alpha');
        const alphaRows = await client.query('SELECT * FROM items');
        expect(alphaRows.rows).toHaveLength(2);

        // Then switch to beta on same connection
        await strategy.applyIsolation(client, 'beta');
        const betaRows = await client.query('SELECT * FROM items');
        expect(betaRows.rows).toHaveLength(1);

        await client.query('COMMIT');
      } finally {
        client.release();
      }
    });
  });

  describe('autoCreate', () => {
    it('should create a new schema on first use when autoCreate is true', async () => {
      const strategy = new SchemaStrategy({ autoCreate: true });

      const client = await superPool.connect();
      try {
        await client.query('BEGIN');
        await strategy.applyIsolation(client, 'gamma');

        // Verify schema was created
        const result = await client.query(
          "SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'tenant_gamma'",
        );
        expect(result.rows).toHaveLength(1);
        expect(result.rows[0].schema_name).toBe('tenant_gamma');

        await client.query('COMMIT');
      } finally {
        client.release();
      }
    });

    it('should allow creating tables in auto-created schema', async () => {
      const strategy = new SchemaStrategy({ autoCreate: true });

      const client = await superPool.connect();
      try {
        await client.query('BEGIN');
        await strategy.applyIsolation(client, 'gamma');

        // Create and use a table in the auto-created schema
        await client.query('CREATE TABLE IF NOT EXISTS items (id SERIAL PRIMARY KEY, name TEXT)');
        await client.query("INSERT INTO items (name) VALUES ('Gamma Item')");
        const rows = await client.query('SELECT * FROM items');
        expect(rows.rows).toHaveLength(1);
        expect(rows.rows[0].name).toBe('Gamma Item');

        await client.query('COMMIT');
      } finally {
        client.release();
      }
    });
  });

  describe('custom nameTemplate', () => {
    it('should resolve schema name with custom template', async () => {
      // Create schema matching custom template
      await superPool.query('CREATE SCHEMA IF NOT EXISTS org_alpha');
      await superPool.query('CREATE TABLE IF NOT EXISTS org_alpha.items (id SERIAL PRIMARY KEY, name TEXT)');
      await superPool.query("INSERT INTO org_alpha.items (name) VALUES ('Org Alpha Item')");

      const strategy = new SchemaStrategy({ nameTemplate: 'org_{{tenantId}}' });
      const rows = await queryWithSchema(strategy, 'alpha', 'SELECT * FROM items');
      expect(rows).toHaveLength(1);
      expect(rows[0].name).toBe('Org Alpha Item');

      // Cleanup
      await superPool.query('DROP SCHEMA IF EXISTS org_alpha CASCADE');
    });
  });
});

