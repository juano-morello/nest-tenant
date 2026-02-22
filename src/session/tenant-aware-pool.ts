import { Inject, Injectable } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TENANT_MODULE_OPTIONS, TENANT_ISOLATION_STRATEGY } from '../constants';
import { TenantModuleOptions } from '../interfaces/tenant-module-options.interface';
import { TenantScopedConnection } from '../interfaces/tenant-scoped-connection.interface';
import {
  TENANT_SESSION_SET,
  TenantSessionSetEvent,
} from '../events/tenant.events';
import { TenantIsolationStrategy } from '../strategies/strategy.interface';
import { TenantStore } from '../context/tenant-store';
import { ConnectionTracker } from './connection-tracker';

class TenantScopedConnectionImpl implements TenantScopedConnection {
  private released = false;
  private _savepointCounter = 0;

  constructor(
    readonly client: PoolClient,
    readonly tenantId: string,
    private readonly onRelease?: () => void,
  ) {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async query<T extends QueryResultRow = any>(
    text: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    values?: any[],
  ): Promise<QueryResult<T>> {
    if (this.released) {
      throw new Error('Cannot query a released TenantScopedConnection');
    }
    return this.client.query<T>(text, values);
  }

  async release(): Promise<void> {
    if (this.released) return;
    this.released = true;
    try {
      await this.client.query('COMMIT');
    } finally {
      this.client.release();
      this.onRelease?.();
    }
  }

  async rollback(): Promise<void> {
    if (this.released) return;
    this.released = true;
    try {
      await this.client.query('ROLLBACK');
    } finally {
      this.client.release();
      this.onRelease?.();
    }
  }

  /**
   * Create a new savepoint and return its name.
   * Used internally by withTransaction() for nested transactions.
   */
  async createSavepoint(): Promise<string> {
    this._savepointCounter++;
    const name = `sp_${this._savepointCounter}`;
    await this.client.query(`SAVEPOINT ${name}`);
    return name;
  }

  /**
   * Release (commit) a savepoint.
   */
  async releaseSavepoint(name: string): Promise<void> {
    await this.client.query(`RELEASE SAVEPOINT ${name}`);
  }

  /**
   * Rollback to a savepoint.
   */
  async rollbackToSavepoint(name: string): Promise<void> {
    await this.client.query(`ROLLBACK TO SAVEPOINT ${name}`);
  }
}

@Injectable()
export class TenantAwarePool {
  private readonly pool: Pool;

  constructor(
    @Inject(TENANT_MODULE_OPTIONS)
    private readonly options: TenantModuleOptions,
    @Inject(TENANT_ISOLATION_STRATEGY)
    private readonly strategy: TenantIsolationStrategy,
    private readonly store: TenantStore,
    private readonly eventEmitter: EventEmitter2,
    private readonly connectionTracker: ConnectionTracker,
  ) {
    this.pool = options.database.pool;
  }

  async getConnection(): Promise<TenantScopedConnection> {
    const tenantId = this.store.getId();

    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
    } catch (error) {
      client.release();
      throw error;
    }

    try {
      await this.strategy.applyIsolation(client, tenantId);
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
      throw error;
    }

    const event: TenantSessionSetEvent = {
      tenantId,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      connectionId: (client as any).processID ?? 0,
      sessionVariable:
        this.options.database.sessionVariable ?? 'app.current_tenant',
      timestamp: new Date(),
    };
    this.eventEmitter.emit(TENANT_SESSION_SET, event);

    this.connectionTracker.increment();
    return new TenantScopedConnectionImpl(client, tenantId, () => {
      this.connectionTracker.decrement();
    });
  }

  async withConnection<T>(
    callback: (connection: TenantScopedConnection) => Promise<T>,
  ): Promise<T> {
    const connection = await this.getConnection();
    this.store.setActiveConnection(connection);
    try {
      const result = await callback(connection);
      await connection.release();
      return result;
    } catch (error) {
      try {
        await connection.rollback();
      } catch {
        // Swallow rollback error — original error is more important
      }
      throw error;
    } finally {
      this.store.setActiveConnection(undefined);
    }
  }

  /**
   * Execute a callback within a transaction.
   *
   * - If called OUTSIDE withConnection(): behaves identically to withConnection()
   *   (acquires a new connection, BEGIN/COMMIT/ROLLBACK).
   * - If called INSIDE withConnection() (nested): uses SAVEPOINT/RELEASE SAVEPOINT/
   *   ROLLBACK TO SAVEPOINT on the existing connection.
   */
  async withTransaction<T>(
    callback: (connection: TenantScopedConnection) => Promise<T>,
  ): Promise<T> {
    const existingConnection = this.store.getActiveConnection();

    if (!existingConnection) {
      // Top-level: behave identically to withConnection()
      return this.withConnection(callback);
    }

    // Nested: use SAVEPOINT on the existing connection
    const impl = existingConnection as TenantScopedConnectionImpl;
    const savepointName = await impl.createSavepoint();
    try {
      const result = await callback(existingConnection);
      await impl.releaseSavepoint(savepointName);
      return result;
    } catch (error) {
      try {
        await impl.rollbackToSavepoint(savepointName);
      } catch {
        // Swallow rollback error — original error is more important
      }
      throw error;
    }
  }
}

