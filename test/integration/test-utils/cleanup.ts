import { Pool } from 'pg';
import { seedTestData } from './seed-tenants';

export async function cleanAndReseed(pool: Pool): Promise<void> {
  // Use superuser pool (bypasses RLS)
  await pool.query('TRUNCATE test_items, test_config CASCADE');
  await seedTestData(pool);
}

