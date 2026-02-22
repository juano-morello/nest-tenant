export function renderPrismaSetupTemplate(): string {
  return `import { Module } from '@nestjs/common';
import { TenantPrismaModule } from '@juanomorello/nest-tenant/prisma';
import { PrismaClient } from '@prisma/client';

const prismaClient = new PrismaClient();

/**
 * Prisma adapter setup for nest-tenant.
 * Import this module alongside TenantModule in your AppModule.
 *
 * The adapter wraps PrismaClient to automatically apply
 * SET LOCAL for tenant isolation on every query.
 */
@Module({
  imports: [
    TenantPrismaModule.forRoot({
      client: prismaClient,
    }),
  ],
  exports: [TenantPrismaModule],
})
export class TenantPrismaSetupModule {}
`;
}

