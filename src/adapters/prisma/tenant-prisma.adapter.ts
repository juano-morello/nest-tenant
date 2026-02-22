import { Injectable, Inject, OnModuleDestroy } from '@nestjs/common';
import { TenantOrmAdapter } from '../adapter.interface';
import { TenantContext } from '../../context/tenant-context.service';

/**
 * Injection token for Prisma adapter options.
 * Defined here (not in the module) to avoid circular imports.
 */
export const TENANT_PRISMA_OPTIONS = Symbol('TENANT_PRISMA_OPTIONS');

/**
 * Prisma-compatible client interface for tenant-scoped operations.
 *
 * This represents the transaction client (`tx`) returned by Prisma's
 * interactive `$transaction()`. It supports all Prisma model operations
 * plus raw query methods.
 */
export interface TenantPrismaClient {
  /** Execute a raw SQL query with tagged template literal. */
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<number>;
  /** Execute a raw SQL query with a plain string. */
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
  /** Query raw SQL with tagged template literal. */
  $queryRaw<T = unknown>(query: TemplateStringsArray, ...values: unknown[]): Promise<T>;
  /** Query raw SQL with a plain string. */
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
  /** Allow any Prisma model access (e.g., tx.user.findMany()). */
  [key: string]: unknown;
}

/**
 * Prisma adapter for `@juanomorello/nest-tenant`.
 *
 * Implements `TenantOrmAdapter<TenantPrismaClient>` using Prisma's interactive
 * transactions for tenant scoping. Each `withClient()` call:
 * 1. Starts a Prisma interactive transaction (`prisma.$transaction(async (tx) => { ... })`)
 * 2. Executes `SET LOCAL` via `tx.$executeRawUnsafe()` to set the tenant session variable
 * 3. Passes `tx` (the transaction client) to the callback
 * 4. Transaction auto-commits on success, auto-rollbacks on error
 *
 * The tenant ID is obtained from `TenantContext.getId()`.
 *
 * @example
 * ```typescript
 * @Injectable()
 * export class UserService {
 *   constructor(private readonly adapter: TenantPrismaAdapter) {}
 *
 *   async findAll(): Promise<User[]> {
 *     return this.adapter.withClient(async (prisma) => {
 *       return prisma.user.findMany();
 *     });
 *   }
 * }
 * ```
 */
@Injectable()
export class TenantPrismaAdapter
  implements TenantOrmAdapter<TenantPrismaClient>, OnModuleDestroy
{
  private readonly prismaClient: TenantPrismaClient;

  constructor(
    private readonly tenantContext: TenantContext,
    @Inject(TENANT_PRISMA_OPTIONS)
    options: { client: TenantPrismaClient },
  ) {
    this.prismaClient = options.client;
  }

  /**
   * Execute a callback with a tenant-scoped Prisma transaction client.
   *
   * Opens an interactive transaction, sets the tenant session variable
   * via SET LOCAL, then passes the transaction client to the callback.
   * The transaction commits on success and rolls back on error.
   */
  async withClient<T>(
    callback: (client: TenantPrismaClient) => Promise<T>,
  ): Promise<T> {
    const tenantId = this.tenantContext.getId();
    const prisma = this.prismaClient as TenantPrismaClient & {
      $transaction: <R>(
        fn: (tx: TenantPrismaClient) => Promise<R>,
      ) => Promise<R>;
    };

    return prisma.$transaction(async (tx: TenantPrismaClient) => {
      // Set the tenant session variable within this transaction.
      // SET LOCAL ensures the variable is scoped to this transaction only.
      await tx.$executeRawUnsafe(
        "SELECT set_config('app.current_tenant', $1, true)",
        tenantId,
      );
      return callback(tx);
    });
  }

  /**
   * Called during module shutdown. No additional cleanup needed
   * since the PrismaClient lifecycle is owned by the consumer.
   */
  async onDestroy(): Promise<void> {
    // No-op: The PrismaClient instance is owned by the consumer,
    // not by this adapter. They are responsible for calling $disconnect().
  }

  /** NestJS lifecycle hook — delegates to onDestroy(). */
  async onModuleDestroy(): Promise<void> {
    return this.onDestroy();
  }
}

