// Base adapter interface
export type { TenantOrmAdapter } from '../adapter.interface';

// Drizzle adapter
export { TenantDrizzleAdapter } from './tenant-drizzle.adapter';
export type { TenantDrizzleClient } from './tenant-drizzle.adapter';

// Drizzle module
export { TenantDrizzleModule } from './tenant-drizzle.module';
export type {
  TenantDrizzleOptions,
  TenantDrizzleAsyncOptions,
  TenantDrizzleOptionsFactory,
} from './tenant-drizzle.module';

