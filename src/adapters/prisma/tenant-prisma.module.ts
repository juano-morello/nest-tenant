import {
  DynamicModule,
  Module,
  OnModuleInit,
  Logger,
  Provider,
} from '@nestjs/common';
import type { ModuleMetadata, Type } from '@nestjs/common';
import {
  TenantPrismaAdapter,
  TenantPrismaClient,
  TENANT_PRISMA_OPTIONS,
} from './tenant-prisma.adapter';

// ─── Options ───────────────────────────────────────────────────────

export interface TenantPrismaOptions {
  /** Base PrismaClient instance (shared, not per-tenant). */
  client: TenantPrismaClient;
}

export interface TenantPrismaOptionsFactory {
  createTenantPrismaOptions():
    | TenantPrismaOptions
    | Promise<TenantPrismaOptions>;
}

export interface TenantPrismaAsyncOptions
  extends Pick<ModuleMetadata, 'imports'> {
  inject?: unknown[];
  useFactory?: (
    ...args: unknown[]
  ) => TenantPrismaOptions | Promise<TenantPrismaOptions>;
  useClass?: Type<TenantPrismaOptionsFactory>;
  useExisting?: Type<TenantPrismaOptionsFactory>;
}

// ─── Module ────────────────────────────────────────────────────────

/**
 * NestJS dynamic module for the Prisma tenant adapter.
 *
 * Requires `TenantModule` to be imported first (provides `TenantContext`).
 *
 * @example
 * ```typescript
 * @Module({
 *   imports: [
 *     TenantModule.forRoot({ ... }),
 *     TenantPrismaModule.forRoot({ client: new PrismaClient() }),
 *   ],
 * })
 * export class AppModule {}
 * ```
 */
@Module({})
export class TenantPrismaModule implements OnModuleInit {
  private readonly logger = new Logger(TenantPrismaModule.name);

  onModuleInit(): void {
    // Verify @prisma/client peer dependency is available
    try {
      require.resolve('@prisma/client');
    } catch {
      throw new Error(
        '@prisma/client is required for TenantPrismaModule. Install it: npm install @prisma/client',
      );
    }
    this.logger.log('TenantPrismaModule initialized');
  }

  static forRoot(options: TenantPrismaOptions): DynamicModule {
    const providers: Provider[] = [
      {
        provide: TENANT_PRISMA_OPTIONS,
        useValue: options,
      },
      TenantPrismaAdapter,
    ];

    return {
      module: TenantPrismaModule,
      providers,
      exports: [TenantPrismaAdapter],
    };
  }

  static forRootAsync(options: TenantPrismaAsyncOptions): DynamicModule {
    const asyncProviders = TenantPrismaModule.createAsyncProviders(options);

    return {
      module: TenantPrismaModule,
      imports: [...(options.imports ?? [])],
      providers: [...asyncProviders, TenantPrismaAdapter],
      exports: [TenantPrismaAdapter],
    };
  }

  private static createAsyncProviders(
    options: TenantPrismaAsyncOptions,
  ): Provider[] {
    if (options.useFactory) {
      return [
        {
          provide: TENANT_PRISMA_OPTIONS,
          useFactory: options.useFactory,
          inject: (options.inject as never[]) ?? [],
        },
      ];
    }

    const optionsProvider: Provider = {
      provide: TENANT_PRISMA_OPTIONS,
      useFactory: async (factory: TenantPrismaOptionsFactory) =>
        factory.createTenantPrismaOptions(),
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

