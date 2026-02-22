import {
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
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  TENANT_MODULE_OPTIONS,
  TENANT_RESOLVER,
  DEFAULT_SESSION_VARIABLE,
} from './constants';
import {
  TenantModuleOptions,
  TenantModuleAsyncOptions,
  TenantModuleOptionsFactory,
} from './interfaces/tenant-module-options.interface';
import { ResolverFactory } from './resolvers/resolver.factory';
import { TenantStore } from './context/tenant-store';
import { TenantContextMiddleware } from './context/tenant-context.middleware';
import { TenantContext } from './context/tenant-context.service';
import { SessionManager } from './session/session-manager';
import { TenantAwarePool } from './session/tenant-aware-pool';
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
  ) {}

  static forRoot(options: TenantModuleOptions): DynamicModule {
    const providers: Provider[] = [
      { provide: TENANT_MODULE_OPTIONS, useValue: options },
      {
        provide: TENANT_RESOLVER,
        useFactory: () => ResolverFactory.create(options.resolver),
      },
      TenantStore,
      SessionManager,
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
        TenantStore,
        SessionManager,
        TenantAwarePool,
        BypassService,
        TenantContext,
        { provide: APP_GUARD, useClass: TenantGuard },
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

  async onModuleDestroy(): Promise<void> {
    this.logger.log('TenantModule is shutting down');
  }
}


