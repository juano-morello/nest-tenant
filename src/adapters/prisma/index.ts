// Base adapter interface
export type { TenantOrmAdapter } from '../adapter.interface';

// Prisma adapter
export { TenantPrismaAdapter } from './tenant-prisma.adapter';
export type { TenantPrismaClient } from './tenant-prisma.adapter';

// Prisma module
export { TenantPrismaModule } from './tenant-prisma.module';
export type {
  TenantPrismaOptions,
  TenantPrismaAsyncOptions,
  TenantPrismaOptionsFactory,
} from './tenant-prisma.module';

