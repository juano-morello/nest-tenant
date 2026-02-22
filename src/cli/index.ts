import { Command } from 'commander';
import { runInitCommand } from './commands/init.command';
import { runMigrationCommand } from './commands/migration.command';
import { runPolicyCommand } from './commands/policy.command';

// Read version from package.json
// eslint-disable-next-line @typescript-eslint/no-var-requires
const packageJson = require('../../package.json');

const program = new Command();

program
  .name('nest-tenant')
  .description('CLI tool for @juanomorello/nest-tenant — multi-tenant RLS setup')
  .version(packageJson.version, '-v, --version');

program
  .command('init')
  .description('Interactive wizard to set up multi-tenant configuration')
  .action(async () => {
    try {
      await runInitCommand();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`\n❌ Init failed: ${message}`);
      process.exit(1);
    }
  });

program
  .command('migration:create')
  .argument('<name>', 'Name for the migration (e.g., add-orders-rls)')
  .description('Generate a timestamped SQL migration with RLS policy template')
  .action(async (name: string) => {
    try {
      await runMigrationCommand(name);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`\n❌ Migration creation failed: ${message}`);
      process.exit(1);
    }
  });

program
  .command('policy:generate')
  .description('Generate RLS policies from a YAML/JSON config file')
  .requiredOption(
    '-c, --config <file>',
    'Path to the policy config file (YAML or JSON)',
  )
  .action(async (options: { config: string }) => {
    try {
      await runPolicyCommand(options.config);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`\n❌ Policy generation failed: ${message}`);
      process.exit(1);
    }
  });

program.parse();

