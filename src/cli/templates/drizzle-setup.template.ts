export function renderDrizzleSetupTemplate(): string {
  return `import { Module } from '@nestjs/common';
import { TenantDrizzleModule } from '@juanomorello/nest-tenant/drizzle';
import * as schema from './drizzle/schema';

/**
 * Drizzle adapter setup for nest-tenant.
 * Import this module alongside TenantModule in your AppModule.
 *
 * The adapter wraps Drizzle's pg driver to automatically apply
 * SET LOCAL for tenant isolation on every query.
 */
@Module({
  imports: [
    TenantDrizzleModule.forRoot({
      schema,
    }),
  ],
  exports: [TenantDrizzleModule],
})
export class TenantDrizzleSetupModule {}
`;
}

