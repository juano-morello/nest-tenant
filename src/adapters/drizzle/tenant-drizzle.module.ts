import {
  DynamicModule,
  Module,
  OnModuleInit,
  Logger,
  Provider,
} from '@nestjs/common';
import type { ModuleMetadata, Type } from '@nestjs/common';
import {
  TenantDrizzleAdapter,
  TenantDrizzleAdapterOptions,
  DrizzleFactory,
  TENANT_DRIZZLE_OPTIONS,
} from './tenant-drizzle.adapter';

// ─── Options ───────────────────────────────────────────────────────

export interface TenantDrizzleOptions {
  /** Drizzle schema (for type safety). Optional. */
  schema?: Record<string, unknown>;
}

export interface TenantDrizzleOptionsFactory {
  createTenantDrizzleOptions():
    | TenantDrizzleOptions
    | Promise<TenantDrizzleOptions>;
}

export interface TenantDrizzleAsyncOptions
  extends Pick<ModuleMetadata, 'imports'> {
  inject?: unknown[];
  useFactory?: (
    ...args: unknown[]
  ) => TenantDrizzleOptions | Promise<TenantDrizzleOptions>;
  useClass?: Type<TenantDrizzleOptionsFactory>;
  useExisting?: Type<TenantDrizzleOptionsFactory>;
}

// ─── Module ────────────────────────────────────────────────────────

/**
 * NestJS dynamic module for the Drizzle tenant adapter.
 *
 * Requires `TenantModule` to be imported first (provides `TenantContext`).
 *
 * @example
 * ```typescript
 * @Module({
 *   imports: [
 *     TenantModule.forRoot({ ... }),
 *     TenantDrizzleModule.forRoot({ schema: mySchema }),
 *   ],
 * })
 * export class AppModule {}
 * ```
 */
@Module({})
export class TenantDrizzleModule implements OnModuleInit {
  private readonly logger = new Logger(TenantDrizzleModule.name);

  onModuleInit(): void {
    // Verify drizzle-orm peer dependency is available
    try {
      require.resolve('drizzle-orm');
    } catch {
      throw new Error(
        'drizzle-orm is required for TenantDrizzleModule. Install it: npm install drizzle-orm',
      );
    }
    this.logger.log('TenantDrizzleModule initialized');
  }

  /**
   * Load the `drizzle` factory function from `drizzle-orm/node-postgres`.
   * Called at module registration time (static methods).
   */
  private static loadDrizzleFn(): DrizzleFactory {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
      const mod = require('drizzle-orm/node-postgres');
      return mod.drizzle;
    } catch {
      throw new Error(
        'drizzle-orm is required for TenantDrizzleModule. Install it: npm install drizzle-orm',
      );
    }
  }

  static forRoot(options?: TenantDrizzleOptions): DynamicModule {
    const drizzleFn = TenantDrizzleModule.loadDrizzleFn();
    const adapterOptions: TenantDrizzleAdapterOptions = {
      ...options,
      drizzleFn,
    };

    const providers: Provider[] = [
      {
        provide: TENANT_DRIZZLE_OPTIONS,
        useValue: adapterOptions,
      },
      TenantDrizzleAdapter,
    ];

    return {
      module: TenantDrizzleModule,
      providers,
      exports: [TenantDrizzleAdapter],
    };
  }

  static forRootAsync(options: TenantDrizzleAsyncOptions): DynamicModule {
    const asyncProviders = TenantDrizzleModule.createAsyncProviders(options);

    return {
      module: TenantDrizzleModule,
      imports: [...(options.imports ?? [])],
      providers: [...asyncProviders, TenantDrizzleAdapter],
      exports: [TenantDrizzleAdapter],
    };
  }

  private static createAsyncProviders(
    options: TenantDrizzleAsyncOptions,
  ): Provider[] {
    const drizzleFn = TenantDrizzleModule.loadDrizzleFn();

    if (options.useFactory) {
      return [
        {
          provide: TENANT_DRIZZLE_OPTIONS,
          useFactory: async (...args: unknown[]) => {
            const userOptions = await options.useFactory!(...args);
            return { ...userOptions, drizzleFn } as TenantDrizzleAdapterOptions;
          },
          inject: (options.inject as never[]) ?? [],
        },
      ];
    }

    const optionsProvider: Provider = {
      provide: TENANT_DRIZZLE_OPTIONS,
      useFactory: async (factory: TenantDrizzleOptionsFactory) => {
        const userOptions = await factory.createTenantDrizzleOptions();
        return { ...userOptions, drizzleFn } as TenantDrizzleAdapterOptions;
      },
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

