import { Pool } from 'pg';

export const TENANT_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
export const TENANT_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
export const TENANT_C = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

export async function seedTestData(pool: Pool): Promise<void> {
  // Seed as superuser (bypasses RLS)
  await pool.query(`
    INSERT INTO test_items (tenant_id, name) VALUES
      ('${TENANT_A}', 'Item A1'),
      ('${TENANT_A}', 'Item A2'),
      ('${TENANT_B}', 'Item B1'),
      ('${TENANT_C}', 'Item C1'),
      ('${TENANT_C}', 'Item C2'),
      ('${TENANT_C}', 'Item C3');
  `);

  await pool.query(`
    INSERT INTO test_config (tenant_id, key, value) VALUES
      ('${TENANT_A}', 'theme', 'dark'),
      ('${TENANT_B}', 'theme', 'light'),
      (NULL, 'app_version', '1.0.0'),
      (NULL, 'maintenance', 'false');
  `);
}

