import * as fs from 'fs/promises';
import * as path from 'path';
import { generateTimestamp } from '../utils/timestamp';
import { renderMigrationTemplate } from '../templates/migration.template';

/**
 * Run the migration:create command.
 * Generates a timestamped SQL migration file with RLS policy template.
 *
 * @param name - The migration name (e.g., 'add-orders-rls')
 */
export async function runMigrationCommand(name: string): Promise<void> {
  const cwd = process.cwd();
  const timestamp = generateTimestamp();
  const sanitizedName = name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${timestamp}_${sanitizedName}.sql`;
  const migrationsDir = path.join(cwd, 'migrations');
  const filePath = path.join(migrationsDir, filename);

  // Ensure migrations directory exists
  await fs.mkdir(migrationsDir, { recursive: true });

  const content = renderMigrationTemplate(sanitizedName);
  await fs.writeFile(filePath, content, 'utf-8');

  console.log(`\n✅ Migration created: migrations/${filename}`);
  console.log('   Edit the file to add your RLS policies.');
}

