import {
  DynamicModule,
  Module,
  OnModuleInit,
  Logger,
  Provider,
} from '@nestjs/common';
import type { ModuleMetadata, Type } from '@nestjs/common';
import { TenantTypeOrmAdapter } from './tenant-typeorm.adapter';

// ─── Options ──────────────────────────────────────────────────────

const TENANT_TYPEORM_OPTIONS = Symbol('TENANT_TYPEORM_OPTIONS');

export interface TenantTypeOrmOptions {
  /**
   * TypeORM DataSource options for entity metadata.
   * Currently reserved for future use when full DataSource integration is added.
   */
  dataSourceOptions?: Record<string, unknown>;
}

export interface TenantTypeOrmOptionsFactory {
  createTenantTypeOrmOptions():
    | TenantTypeOrmOptions
    | Promise<TenantTypeOrmOptions>;
}

export interface TenantTypeOrmAsyncOptions
  extends Pick<ModuleMetadata, 'imports'> {
  inject?: unknown[];
  useFactory?: (
    ...args: unknown[]
  ) => TenantTypeOrmOptions | Promise<TenantTypeOrmOptions>;
  useClass?: Type<TenantTypeOrmOptionsFactory>;
  useExisting?: Type<TenantTypeOrmOptionsFactory>;
}

// ─── Module ───────────────────────────────────────────────────────

/**
 * NestJS dynamic module for the TypeORM tenant adapter.
 *
 * Requires `TenantModule` to be imported first (provides `TenantAwarePool`).
 *
 * @example
 * ```typescript
 * @Module({
 *   imports: [
 *     TenantModule.forRoot({ ... }),
 *     TenantTypeOrmModule.forRoot(),
 *   ],
 * })
 * export class AppModule {}
 * ```
 */
@Module({})
export class TenantTypeOrmModule implements OnModuleInit {
  private readonly logger = new Logger(TenantTypeOrmModule.name);

  onModuleInit(): void {
    // Verify typeorm peer dependency is available
    try {
      require.resolve('typeorm');
    } catch {
      throw new Error(
        'TypeORM is required for TenantTypeOrmModule. Install it: npm install typeorm',
      );
    }
    this.logger.log('TenantTypeOrmModule initialized');
  }

  static forRoot(options?: TenantTypeOrmOptions): DynamicModule {
    const providers: Provider[] = [
      {
        provide: TENANT_TYPEORM_OPTIONS,
        useValue: options ?? {},
      },
      TenantTypeOrmAdapter,
    ];

    return {
      module: TenantTypeOrmModule,
      providers,
      exports: [TenantTypeOrmAdapter],
    };
  }

  static forRootAsync(options: TenantTypeOrmAsyncOptions): DynamicModule {
    const asyncProviders = TenantTypeOrmModule.createAsyncProviders(options);

    return {
      module: TenantTypeOrmModule,
      imports: [...(options.imports ?? [])],
      providers: [...asyncProviders, TenantTypeOrmAdapter],
      exports: [TenantTypeOrmAdapter],
    };
  }

  private static createAsyncProviders(
    options: TenantTypeOrmAsyncOptions,
  ): Provider[] {
    if (options.useFactory) {
      return [
        {
          provide: TENANT_TYPEORM_OPTIONS,
          useFactory: options.useFactory,
          inject: (options.inject as never[]) ?? [],
        },
      ];
    }

    const optionsProvider: Provider = {
      provide: TENANT_TYPEORM_OPTIONS,
      useFactory: async (factory: TenantTypeOrmOptionsFactory) =>
        factory.createTenantTypeOrmOptions(),
      inject: [options.useExisting ?? options.useClass!],
    };

    if (options.useClass) {
      return [
        { provide: options.useClass, useClass: options.useClass },
        optionsProvider,
      ];
    }

    return [optionsProvider];
  }
}

