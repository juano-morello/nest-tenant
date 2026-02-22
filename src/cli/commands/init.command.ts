import * as fs from 'fs/promises';
import * as path from 'path';
import { runPrompts, confirm } from '../utils/prompt';
import { generateTimestamp } from '../utils/timestamp';
import {
  renderConfigTemplate,
  ConfigTemplateOptions,
  renderRlsSetupMigration,
} from '../templates';
import { renderTypeormSetupTemplate } from '../templates/typeorm-setup.template';
import { renderPrismaSetupTemplate } from '../templates/prisma-setup.template';
import { renderDrizzleSetupTemplate } from '../templates/drizzle-setup.template';

interface InitAnswers {
  resolverType: ConfigTemplateOptions['resolverType'];
  ormAdapter: ConfigTemplateOptions['ormAdapter'];
  sessionVariable: string;
  strategy: ConfigTemplateOptions['strategy'];
}

/**
 * Detect if the current project is a NestJS project by checking
 * for @nestjs/core in package.json dependencies.
 */
async function detectNestProject(cwd: string): Promise<boolean> {
  try {
    const pkgPath = path.join(cwd, 'package.json');
    const content = await fs.readFile(pkgPath, 'utf-8');
    const pkg = JSON.parse(content);
    const allDeps = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.peerDependencies,
    };
    return '@nestjs/core' in allDeps;
  } catch {
    return false;
  }
}

/**
 * Check if a file exists.
 */
async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Write a file, prompting for overwrite if it already exists.
 * Returns true if the file was written, false if skipped.
 */
export async function writeFileWithOverwriteCheck(
  filePath: string,
  content: string,
): Promise<boolean> {
  if (await fileExists(filePath)) {
    const overwrite = await confirm(
      `File ${path.basename(filePath)} already exists. Overwrite?`,
    );
    if (!overwrite) {
      console.log(`  Skipped: ${filePath}`);
      return false;
    }
  }
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, 'utf-8');
  console.log(`  Created: ${filePath}`);
  return true;
}

/**
 * Append DATABASE_URL to .env.example if not already present.
 */
async function updateEnvExample(cwd: string): Promise<void> {
  const envPath = path.join(cwd, '.env.example');
  let content = '';
  try {
    content = await fs.readFile(envPath, 'utf-8');
  } catch {
    // File doesn't exist, will create it
  }

  if (!content.includes('DATABASE_URL')) {
    const addition = content.length > 0 && !content.endsWith('\n')
      ? '\nDATABASE_URL=postgresql://user:password@localhost:5432/mydb\n'
      : 'DATABASE_URL=postgresql://user:password@localhost:5432/mydb\n';
    await fs.writeFile(envPath, content + addition, 'utf-8');
    console.log('  Updated: .env.example (added DATABASE_URL)');
  } else {
    console.log('  Skipped: .env.example (DATABASE_URL already present)');
  }
}

/**
 * Run the init command — interactive wizard for project setup.
 */
export async function runInitCommand(): Promise<void> {
  const cwd = process.cwd();

  // Detect NestJS project
  const isNest = await detectNestProject(cwd);
  if (!isNest) {
    console.warn(
      '⚠️  Warning: @nestjs/core not found in package.json. ' +
        'This does not appear to be a NestJS project. ' +
        'Files will still be generated.',
    );
  }

  console.log('\n🏗️  nest-tenant init — Project Setup Wizard\n');

  const answers = await runPrompts<InitAnswers>([
    {
      type: 'select',
      name: 'resolverType',
      message: 'How should tenant ID be resolved?',
      choices: [
        { title: 'HTTP Header (x-tenant-id)', value: 'header' },
        { title: 'JWT Claim', value: 'jwt' },
        { title: 'Subdomain', value: 'subdomain' },
        { title: 'Custom resolver', value: 'custom' },
      ],
      initial: 0,
    },
    {
      type: 'select',
      name: 'ormAdapter',
      message: 'Which ORM adapter do you want to use?',
      choices: [
        { title: 'None (raw pg)', value: 'none' },
        { title: 'TypeORM', value: 'typeorm' },
        { title: 'Prisma', value: 'prisma' },
        { title: 'Drizzle', value: 'drizzle' },
      ],
      initial: 0,
    },
    {
      type: 'text',
      name: 'sessionVariable',
      message: 'PostgreSQL session variable name:',
      initial: 'app.current_tenant',
    },
    {
      type: 'select',
      name: 'strategy',
      message: 'Tenant isolation strategy:',
      choices: [
        { title: 'Row-Level Security (RLS)', value: 'rls' },
        { title: 'Schema-per-Tenant', value: 'schema' },
      ],
      initial: 0,
    },
  ]);

  console.log('\n📁 Generating files...\n');

  // Generate tenant.config.ts
  const configContent = renderConfigTemplate(answers);
  await writeFileWithOverwriteCheck(
    path.join(cwd, 'tenant.config.ts'),
    configContent,
  );

  // Generate RLS setup migration
  const timestamp = generateTimestamp();
  const migrationContent = renderRlsSetupMigration({
    sessionVariable: answers.sessionVariable,
  });
  await writeFileWithOverwriteCheck(
    path.join(cwd, 'migrations', `${timestamp}_setup_rls.sql`),
    migrationContent,
  );

  // Generate ORM adapter setup if selected
  if (answers.ormAdapter === 'typeorm') {
    await writeFileWithOverwriteCheck(
      path.join(cwd, 'tenant-typeorm.setup.ts'),
      renderTypeormSetupTemplate(),
    );
  } else if (answers.ormAdapter === 'prisma') {
    await writeFileWithOverwriteCheck(
      path.join(cwd, 'tenant-prisma.setup.ts'),
      renderPrismaSetupTemplate(),
    );
  } else if (answers.ormAdapter === 'drizzle') {
    await writeFileWithOverwriteCheck(
      path.join(cwd, 'tenant-drizzle.setup.ts'),
      renderDrizzleSetupTemplate(),
    );
  }

  // Update .env.example
  await updateEnvExample(cwd);

  console.log('\n✅ Setup complete! Next steps:');
  console.log('  1. Review the generated files');
  console.log('  2. Run the RLS migration against your database');
  console.log('  3. Import TenantModule in your AppModule');
  if (answers.ormAdapter !== 'none') {
    console.log(
      `  4. Install the ${answers.ormAdapter} peer dependency if not already installed`,
    );
  }
}

