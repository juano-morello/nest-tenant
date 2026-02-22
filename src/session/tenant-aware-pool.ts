import { Inject, Injectable } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TENANT_MODULE_OPTIONS } from '../constants';
import { TenantModuleOptions } from '../interfaces/tenant-module-options.interface';
import { TenantScopedConnection } from '../interfaces/tenant-scoped-connection.interface';
import {
  TENANT_SESSION_SET,
  TenantSessionSetEvent,
} from '../events/tenant.events';
import { SessionManager } from './session-manager';
import { TenantStore } from '../context/tenant-store';

class TenantScopedConnectionImpl implements TenantScopedConnection {
  private released = false;

  constructor(
    readonly client: PoolClient,
    readonly tenantId: string,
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
    }
  }

  async rollback(): Promise<void> {
    if (this.released) return;
    this.released = true;
    try {
      await this.client.query('ROLLBACK');
    } finally {
      this.client.release();
    }
  }
}

@Injectable()
export class TenantAwarePool {
  private readonly pool: Pool;

  constructor(
    @Inject(TENANT_MODULE_OPTIONS)
    private readonly options: TenantModuleOptions,
    private readonly sessionManager: SessionManager,
    private readonly store: TenantStore,
    private readonly eventEmitter: EventEmitter2,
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
      await this.sessionManager.setTenant(client, tenantId);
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
      sessionVariable: this.sessionManager.sessionVariable,
      timestamp: new Date(),
    };
    this.eventEmitter.emit(TENANT_SESSION_SET, event);

    return new TenantScopedConnectionImpl(client, tenantId);
  }

  async withConnection<T>(
    callback: (connection: TenantScopedConnection) => Promise<T>,
  ): Promise<T> {
    const connection = await this.getConnection();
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
    }
  }
}

