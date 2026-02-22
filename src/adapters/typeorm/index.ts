// Base adapter interface
export type { TenantOrmAdapter } from '../adapter.interface';

// TypeORM adapter
export { TenantTypeOrmAdapter } from './tenant-typeorm.adapter';
export type { TenantQueryRunner } from './tenant-typeorm.adapter';

// TypeORM module
export { TenantTypeOrmModule } from './tenant-typeorm.module';
export type {
  TenantTypeOrmOptions,
  TenantTypeOrmAsyncOptions,
  TenantTypeOrmOptionsFactory,
} from './tenant-typeorm.module';

