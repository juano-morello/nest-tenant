import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool } from 'pg';
import { seedTestData } from './seed-tenants';

let container: StartedPostgreSqlContainer;
let superuserPool: Pool;
let appUserPool: Pool;

const SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Test table with tenant_id column
CREATE TABLE test_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE test_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_items FORCE ROW LEVEL SECURITY;

-- Tenant isolation policy
CREATE POLICY tenant_isolation ON test_items
  USING (tenant_id = current_setting('app.current_tenant')::uuid)
  WITH CHECK (tenant_id = current_setting('app.current_tenant')::uuid);

-- Table with global rows (NULL tenant_id)
CREATE TABLE test_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID,
  key TEXT NOT NULL,
  value TEXT NOT NULL
);

ALTER TABLE test_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_config FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_or_global ON test_config
  USING (
    tenant_id = current_setting('app.current_tenant')::uuid
    OR tenant_id IS NULL
  )
  WITH CHECK (tenant_id = current_setting('app.current_tenant')::uuid);

-- Non-owner role for RLS enforcement
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOINHERIT LOGIN PASSWORD 'app_password';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE test TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
`;

export async function startPostgres(): Promise<void> {
  container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase('test')
    .withUsername('postgres')
    .withPassword('postgres')
    .withExposedPorts(5432)
    .start();

  superuserPool = new Pool({
    host: container.getHost(),
    port: container.getMappedPort(5432),
    database: 'test',
    user: 'postgres',
    password: 'postgres',
    max: 5,
  });

  // Register session variable default
  await superuserPool.query("ALTER DATABASE test SET app.current_tenant = ''");

  // Run schema setup
  await superuserPool.query(SCHEMA_SQL);

  // Seed initial data
  await seedTestData(superuserPool);

  // Create app_user pool (for RLS-enforced tests)
  appUserPool = new Pool({
    host: container.getHost(),
    port: container.getMappedPort(5432),
    database: 'test',
    user: 'app_user',
    password: 'app_password',
    max: 10,
  });
}

export async function stopPostgres(): Promise<void> {
  await appUserPool?.end();
  await superuserPool?.end();
  await container?.stop();
}

export function getSuperuserPool(): Pool {
  return superuserPool;
}

export function getAppUserPool(): Pool {
  return appUserPool;
}

export function getContainer(): StartedPostgreSqlContainer {
  return container;
}

