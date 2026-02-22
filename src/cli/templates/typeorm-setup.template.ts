export function renderTypeormSetupTemplate(): string {
  return `import { Module } from '@nestjs/common';
import { TenantTypeOrmModule } from '@juanomorello/nest-tenant/typeorm';

/**
 * TypeORM adapter setup for nest-tenant.
 * Import this module alongside TenantModule in your AppModule.
 *
 * The adapter uses TenantModule's connection pool and automatically
 * applies SET LOCAL for tenant isolation on every query.
 */
@Module({
  imports: [
    TenantTypeOrmModule.forRoot({
      dataSourceOptions: {
        type: 'postgres',
        entities: [
          // Add your entity classes here
          // e.g., UserEntity, OrderEntity
        ],
        // No host/port/pool config needed — uses TenantModule's pool
      },
    }),
  ],
  exports: [TenantTypeOrmModule],
})
export class TenantTypeOrmSetupModule {}
`;
}

