export interface ConfigTemplateOptions {
  resolverType: 'header' | 'jwt' | 'subdomain' | 'custom';
  ormAdapter: 'none' | 'typeorm' | 'prisma' | 'drizzle';
  sessionVariable: string;
  strategy: 'rls' | 'schema';
}

export function renderConfigTemplate(options: ConfigTemplateOptions): string {
  const resolverImport = getResolverImport(options.resolverType);
  const ormImport = getOrmImport(options.ormAdapter);
  const ormModule = getOrmModule(options.ormAdapter);

  return `import { Module } from '@nestjs/common';
import { TenantModule } from '@juanomorello/nest-tenant';
${resolverImport}${ormImport}import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

@Module({
  imports: [
    TenantModule.forRoot({
      resolver: ${getResolverConfig(options.resolverType)},
      database: {
        pool,
        sessionVariable: '${options.sessionVariable}',
      },${options.strategy === 'schema' ? `\n      strategy: 'schema',` : ''}
    }),${ormModule}
  ],
})
export class AppModule {}
`;
}

function getResolverImport(type: string): string {
  switch (type) {
    case 'jwt':
      return '';
    case 'subdomain':
      return '';
    case 'custom':
      return '';
    default:
      return '';
  }
}

function getResolverConfig(type: string): string {
  switch (type) {
    case 'header':
      return `{ type: 'header', headerName: 'x-tenant-id' }`;
    case 'jwt':
      return `{ type: 'jwt', claimKey: 'tenantId' }`;
    case 'subdomain':
      return `{ type: 'subdomain', position: 0 }`;
    case 'custom':
      return `{
        type: 'custom',
        resolver: (req) => req.headers['x-tenant-id'] as string ?? null,
      }`;
    default:
      return `{ type: 'header', headerName: 'x-tenant-id' }`;
  }
}

function getOrmImport(adapter: string): string {
  switch (adapter) {
    case 'typeorm':
      return `import { TenantTypeOrmModule } from '@juanomorello/nest-tenant/typeorm';\n`;
    case 'prisma':
      return `import { TenantPrismaModule } from '@juanomorello/nest-tenant/prisma';\n`;
    case 'drizzle':
      return `import { TenantDrizzleModule } from '@juanomorello/nest-tenant/drizzle';\n`;
    default:
      return '';
  }
}

function getOrmModule(adapter: string): string {
  switch (adapter) {
    case 'typeorm':
      return `\n    TenantTypeOrmModule.forRoot({
      dataSourceOptions: {
        type: 'postgres',
        entities: [/* your entities */],
      },
    }),`;
    case 'prisma':
      return `\n    TenantPrismaModule.forRoot({
      client: new PrismaClient(),
    }),`;
    case 'drizzle':
      return `\n    TenantDrizzleModule.forRoot({
      schema: {/* your drizzle schema */},
    }),`;
    default:
      return '';
  }
}

