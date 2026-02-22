import {
  CanActivate,
  DynamicModule,
  Global,
  Inject,
  Logger,
  MiddlewareConsumer,
  Module,
  NestModule,
  OnModuleDestroy,
  OnModuleInit,
  Provider,
} from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR, Reflector } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  TENANT_MODULE_OPTIONS,
  TENANT_RESOLVER,
  TENANT_ISOLATION_STRATEGY,
  DEFAULT_SESSION_VARIABLE,
} from './constants';
import {
  TenantModuleOptions,
  TenantModuleAsyncOptions,
  TenantModuleOptionsFactory,
} from './interfaces/tenant-module-options.interface';
import { TenantIsolationStrategy } from './strategies/strategy.interface';
import { RlsStrategy } from './strategies/rls.strategy';
import { SchemaStrategy } from './strategies/schema.strategy';
import { ResolverFactory } from './resolvers/resolver.factory';
import { TenantStore } from './context/tenant-store';
import { TenantContextMiddleware } from './context/tenant-context.middleware';
import { TenantContext } from './context/tenant-context.service';
import { SessionManager } from './session/session-manager';
import { TenantAwarePool } from './session/tenant-aware-pool';
import { ConnectionTracker } from './session/connection-tracker';
import { BypassService } from './session/bypass.service';
import { TenantGuard } from './guards/tenant.guard';
import { BypassRLSInterceptor } from './interceptors/bypass-rls.interceptor';

@Global()
@Module({})
export class TenantModule implements NestModule, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TenantModule.name);

  constructor(
    @Inject(TENANT_MODULE_OPTIONS)
    private readonly options: TenantModuleOptions,
    private readonly connectionTracker: ConnectionTracker,
  ) {}

  /**
   * Create the appropriate TenantIsolationStrategy based on module options.
   */
  private static createStrategy(
    opts: TenantModuleOptions,
    sessionManager: SessionManager,
  ): TenantIsolationStrategy {
    const { strategy } = opts;

    // Custom strategy instance — use directly
    if (strategy && typeof strategy === 'object') {
      return strategy;
    }

    // Schema strategy
    if (strategy === 'schema') {
      return new SchemaStrategy(opts.schema);
    }

    // Default: RLS strategy (backward compatible)
    return new RlsStrategy(sessionManager);
  }

  static forRoot(options: TenantModuleOptions): DynamicModule {
    const providers: Provider[] = [
      { provide: TENANT_MODULE_OPTIONS, useValue: options },
      {
        provide: TENANT_RESOLVER,
        useFactory: () => ResolverFactory.create(options.resolver),
      },
      {
        provide: TENANT_ISOLATION_STRATEGY,
        useFactory: (sessionManager: SessionManager) =>
          TenantModule.createStrategy(options, sessionManager),
        inject: [SessionManager],
      },
      TenantStore,
      SessionManager,
      ConnectionTracker,
      TenantAwarePool,
      BypassService,
      TenantContext,
      { provide: APP_INTERCEPTOR, useClass: BypassRLSInterceptor },
    ];

    if (options.guard?.enabled !== false) {
      providers.push({ provide: APP_GUARD, useClass: TenantGuard });
    }

    return {
      module: TenantModule,
      imports: [EventEmitterModule.forRoot()],
      providers,
      exports: [
        TenantContext,
        TENANT_MODULE_OPTIONS,
        TENANT_RESOLVER,
      ],
    };
  }

  static forRootAsync(options: TenantModuleAsyncOptions): DynamicModule {
    const asyncProviders = TenantModule.createAsyncProviders(options);

    return {
      module: TenantModule,
      imports: [...(options.imports ?? []), EventEmitterModule.forRoot()],
      providers: [
        ...asyncProviders,
        {
          provide: TENANT_RESOLVER,
          useFactory: (opts: TenantModuleOptions) =>
            ResolverFactory.create(opts.resolver),
          inject: [TENANT_MODULE_OPTIONS],
        },
        {
          provide: TENANT_ISOLATION_STRATEGY,
          useFactory: (opts: TenantModuleOptions, sessionManager: SessionManager) =>
            TenantModule.createStrategy(opts, sessionManager),
          inject: [TENANT_MODULE_OPTIONS, SessionManager],
        },
        TenantStore,
        SessionManager,
        ConnectionTracker,
        TenantAwarePool,
        BypassService,
        TenantContext,
        {
          provide: APP_GUARD,
          useFactory: (
            opts: TenantModuleOptions,
            reflector: Reflector,
            store: TenantStore,
          ): CanActivate => {
            if (opts.guard?.enabled === false) {
              return { canActivate: () => true };
            }
            return new TenantGuard(reflector, opts, store);
          },
          inject: [TENANT_MODULE_OPTIONS, Reflector, TenantStore],
        },
        { provide: APP_INTERCEPTOR, useClass: BypassRLSInterceptor },
      ],
      exports: [
        TenantContext,
        TENANT_MODULE_OPTIONS,
        TENANT_RESOLVER,
      ],
    };
  }

  private static createAsyncProviders(
    options: TenantModuleAsyncOptions,
  ): Provider[] {
    if (options.useFactory) {
      return [
        {
          provide: TENANT_MODULE_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
      ];
    }

    const optionsProvider: Provider = {
      provide: TENANT_MODULE_OPTIONS,
      useFactory: async (factory: TenantModuleOptionsFactory) =>
        factory.createTenantModuleOptions(),
      inject: [options.useExisting ?? options.useClass!],
    };

    if (options.useClass) {
      return [{ provide: options.useClass, useClass: options.useClass }, optionsProvider];
    }

    return [optionsProvider];
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TenantContextMiddleware).forRoutes('*');
  }

  async onModuleInit(): Promise<void> {
    if (this.options.context?.propagateToLogs) {
      this.logger.warn(
        'context.propagateToLogs is enabled but this feature is not yet implemented. ' +
          'It will be ignored until a future release provides log-context propagation.',
      );
    }

    // Session variable startup check is only relevant for RLS strategy.
    // Schema strategy does not use set_config().
    const strategy = this.options.strategy;
    const isSchemaOnly = strategy === 'schema';

    if (!isSchemaOnly) {
      const sessionVariable =
        this.options.database.sessionVariable ?? DEFAULT_SESSION_VARIABLE;
      const pool = this.options.database.pool;
      const client = await pool.connect();

      try {
        await client.query('BEGIN');
        await client.query('SELECT set_config($1, $2, true)', [
          sessionVariable,
          '__tenant_module_startup_check__',
        ]);
        await client.query('ROLLBACK');
        this.logger.log(
          `Startup check passed: session variable '${sessionVariable}' is writable`,
        );
      } catch (error: unknown) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(
          `TenantModule startup check failed. Cannot set session variable '${sessionVariable}'. ` +
            `Run: ALTER DATABASE <your_db> SET ${sessionVariable} = ''\n` +
            `Original error: ${error instanceof Error ? error.message : String(error)}`,
        );
      } finally {
        client.release();
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.logger.log('TenantModule is shutting down');

    const activeCount = this.connectionTracker.activeCount;
    if (activeCount > 0) {
      this.logger.warn(
        `Waiting for ${activeCount} active connection(s) to drain before shutdown`,
      );

      const timeoutMs = this.options.database.shutdownTimeoutMs ?? 5000;

      const drained = await Promise.race([
        this.connectionTracker.waitForDrain().then(() => true),
        new Promise<false>((resolve) =>
          setTimeout(() => resolve(false), timeoutMs),
        ),
      ]);

      if (!drained) {
        this.logger.error(
          `Shutdown timeout (${timeoutMs}ms) exceeded. ` +
            `${this.connectionTracker.activeCount} connection(s) still active. Proceeding with shutdown.`,
        );
      } else {
        this.logger.log('All connections drained successfully');
      }
    }
  }
}


