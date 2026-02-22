import { Pool } from 'pg';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TenantAwarePool } from '../../../src/session/tenant-aware-pool';
import { TenantNotFoundError } from '../../../src/errors/tenant-not-found.error';
import { TENANT_SESSION_SET } from '../../../src/events/tenant.events';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';
import { TenantIsolationStrategy } from '../../../src/strategies/strategy.interface';
import { TenantStore } from '../../../src/context/tenant-store';
import { ConnectionTracker } from '../../../src/session/connection-tracker';
import {
  createMockPoolClient,
  createMockPool,
  createMockEventEmitter,
} from '../../test-utils/mock-factories';

function createMockStrategy(): jest.Mocked<TenantIsolationStrategy> {
  return {
    applyIsolation: jest.fn().mockResolvedValue(undefined),
    name: 'rls',
  };
}

describe('TenantAwarePool', () => {
  let mockClient: ReturnType<typeof createMockPoolClient>;
  let mockPool: ReturnType<typeof createMockPool>;
  let mockStrategy: jest.Mocked<TenantIsolationStrategy>;
  let mockStore: jest.Mocked<Pick<TenantStore, 'getId' | 'setActiveConnection' | 'getActiveConnection'>>;
  let mockEventEmitter: ReturnType<typeof createMockEventEmitter>;
  let connectionTracker: ConnectionTracker;
  let options: TenantModuleOptions;
  let tenantAwarePool: TenantAwarePool;

  beforeEach(() => {
    mockClient = createMockPoolClient();
    mockPool = createMockPool(mockClient);
    mockStrategy = createMockStrategy();
    mockStore = {
      getId: jest.fn().mockReturnValue('tenant-abc'),
      setActiveConnection: jest.fn(),
      getActiveConnection: jest.fn().mockReturnValue(undefined),
    };
    mockEventEmitter = createMockEventEmitter();
    connectionTracker = new ConnectionTracker();
    options = {
      resolver: { type: 'header' },
      database: { pool: mockPool as unknown as Pool },
    };
    tenantAwarePool = new TenantAwarePool(
      options,
      mockStrategy,
      mockStore as unknown as TenantStore,
      mockEventEmitter as unknown as EventEmitter2,
      connectionTracker,
    );
  });

  it('should acquire connection with BEGIN and applyIsolation', async () => {
    await tenantAwarePool.getConnection();

    expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
    expect(mockStrategy.applyIsolation).toHaveBeenCalledWith(
      mockClient,
      'tenant-abc',
    );
    // Verify order: BEGIN before applyIsolation
    const beginOrder = mockClient.query.mock.invocationCallOrder[0];
    const applyOrder =
      mockStrategy.applyIsolation.mock.invocationCallOrder[0];
    expect(beginOrder).toBeLessThan(applyOrder);
  });

  it('should return TenantScopedConnection with correct tenantId', async () => {
    const connection = await tenantAwarePool.getConnection();
    expect(connection.tenantId).toBe('tenant-abc');
  });

  it('should ROLLBACK and release on BEGIN failure', async () => {
    mockClient.query.mockRejectedValueOnce(new Error('BEGIN failed'));

    await expect(tenantAwarePool.getConnection()).rejects.toThrow(
      'BEGIN failed',
    );
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('should ROLLBACK and release on applyIsolation failure', async () => {
    mockStrategy.applyIsolation.mockRejectedValueOnce(
      new Error('isolation failed'),
    );

    await expect(tenantAwarePool.getConnection()).rejects.toThrow(
      'isolation failed',
    );
    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('should throw TenantNotFoundError when no tenant in context', async () => {
    mockStore.getId.mockImplementation(() => {
      throw new TenantNotFoundError();
    });

    await expect(tenantAwarePool.getConnection()).rejects.toThrow(
      TenantNotFoundError,
    );
    expect(mockPool.connect).not.toHaveBeenCalled();
  });

  it('should emit TENANT_SESSION_SET event on success', async () => {
    await tenantAwarePool.getConnection();

    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      TENANT_SESSION_SET,
      expect.objectContaining({
        tenantId: 'tenant-abc',
        connectionId: 12345,
        sessionVariable: 'app.current_tenant',
        timestamp: expect.any(Date),
      }),
    );
  });

  it('withConnection() should COMMIT exactly once on success', async () => {
    const result = await tenantAwarePool.withConnection(
      async () => 'result',
    );

    expect(result).toBe('result');
    const commitCalls = mockClient.query.mock.calls.filter(
      (call: unknown[]) => call[0] === 'COMMIT',
    );
    expect(commitCalls).toHaveLength(1);
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });

  it('withConnection() should ROLLBACK on callback error (not COMMIT)', async () => {
    await expect(
      tenantAwarePool.withConnection(async () => {
        throw new Error('callback failed');
      }),
    ).rejects.toThrow('callback failed');

    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    const commitCalls = mockClient.query.mock.calls.filter(
      (call: unknown[]) => call[0] === 'COMMIT',
    );
    expect(commitCalls).toHaveLength(0);
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });

  it('release() should be idempotent', async () => {
    const connection = await tenantAwarePool.getConnection();

    await connection.release();
    await connection.release(); // Second call should be no-op

    const commitCalls = mockClient.query.mock.calls.filter(
      (call: unknown[]) => call[0] === 'COMMIT',
    );
    expect(commitCalls).toHaveLength(1);
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });

  it('query() after release() should throw', async () => {
    const connection = await tenantAwarePool.getConnection();
    await connection.release();

    await expect(connection.query('SELECT 1')).rejects.toThrow(
      'Cannot query a released TenantScopedConnection',
    );
  });

  it('rollback() should ROLLBACK and release the connection', async () => {
    const connection = await tenantAwarePool.getConnection();
    await connection.rollback();

    expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });

  it('rollback() should be idempotent', async () => {
    const connection = await tenantAwarePool.getConnection();

    await connection.rollback();
    await connection.rollback(); // Second call should be no-op

    const rollbackCalls = mockClient.query.mock.calls.filter(
      (call: unknown[]) => call[0] === 'ROLLBACK',
    );
    expect(rollbackCalls).toHaveLength(1);
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });

  it('query() after rollback() should throw', async () => {
    const connection = await tenantAwarePool.getConnection();
    await connection.rollback();

    await expect(connection.query('SELECT 1')).rejects.toThrow(
      'Cannot query a released TenantScopedConnection',
    );
  });

  describe('withConnection() active connection tracking', () => {
    it('should set active connection in store during callback', async () => {
      await tenantAwarePool.withConnection(async () => {
        expect(mockStore.setActiveConnection).toHaveBeenCalledWith(
          expect.objectContaining({ tenantId: 'tenant-abc' }),
        );
        return 'result';
      });
    });

    it('should clear active connection after successful callback', async () => {
      await tenantAwarePool.withConnection(async () => 'result');

      // Last call should be clearing the connection
      const calls = mockStore.setActiveConnection.mock.calls;
      expect(calls[calls.length - 1][0]).toBeUndefined();
    });

    it('should clear active connection after callback error', async () => {
      await expect(
        tenantAwarePool.withConnection(async () => {
          throw new Error('callback failed');
        }),
      ).rejects.toThrow('callback failed');

      // Last call should be clearing the connection
      const calls = mockStore.setActiveConnection.mock.calls;
      expect(calls[calls.length - 1][0]).toBeUndefined();
    });
  });

  describe('withTransaction()', () => {
    it('should behave like withConnection() when no active connection (top-level)', async () => {
      mockStore.getActiveConnection.mockReturnValue(undefined);

      const result = await tenantAwarePool.withTransaction(
        async () => 'tx-result',
      );

      expect(result).toBe('tx-result');
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      const commitCalls = mockClient.query.mock.calls.filter(
        (call: unknown[]) => call[0] === 'COMMIT',
      );
      expect(commitCalls).toHaveLength(1);
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    it('should use SAVEPOINT when called inside withConnection() (nested)', async () => {
      // Simulate an active connection already existing
      const existingConnection = await tenantAwarePool.getConnection();
      mockStore.getActiveConnection.mockReturnValue(existingConnection);

      // Reset mock to track only savepoint queries
      mockClient.query.mockClear();
      mockClient.query.mockResolvedValue({});

      const result = await tenantAwarePool.withTransaction(
        async () => 'nested-result',
      );

      expect(result).toBe('nested-result');
      expect(mockClient.query).toHaveBeenCalledWith('SAVEPOINT sp_1');
      expect(mockClient.query).toHaveBeenCalledWith('RELEASE SAVEPOINT sp_1');
      // Should NOT have called BEGIN or COMMIT for the nested transaction
      const beginCalls = mockClient.query.mock.calls.filter(
        (call: unknown[]) => call[0] === 'BEGIN',
      );
      const commitCalls = mockClient.query.mock.calls.filter(
        (call: unknown[]) => call[0] === 'COMMIT',
      );
      expect(beginCalls).toHaveLength(0);
      expect(commitCalls).toHaveLength(0);
    });

    it('should ROLLBACK TO SAVEPOINT on error in nested transaction', async () => {
      const existingConnection = await tenantAwarePool.getConnection();
      mockStore.getActiveConnection.mockReturnValue(existingConnection);

      mockClient.query.mockClear();
      mockClient.query.mockResolvedValue({});

      await expect(
        tenantAwarePool.withTransaction(async () => {
          throw new Error('nested error');
        }),
      ).rejects.toThrow('nested error');

      expect(mockClient.query).toHaveBeenCalledWith('SAVEPOINT sp_1');
      expect(mockClient.query).toHaveBeenCalledWith(
        'ROLLBACK TO SAVEPOINT sp_1',
      );
      // Should NOT have called RELEASE SAVEPOINT
      const releaseCalls = mockClient.query.mock.calls.filter(
        (call: unknown[]) =>
          typeof call[0] === 'string' && call[0].startsWith('RELEASE'),
      );
      expect(releaseCalls).toHaveLength(0);
    });

    it('should support multiple nested savepoints with incrementing names', async () => {
      const existingConnection = await tenantAwarePool.getConnection();
      mockStore.getActiveConnection.mockReturnValue(existingConnection);

      mockClient.query.mockClear();
      mockClient.query.mockResolvedValue({});

      // First nested transaction
      await tenantAwarePool.withTransaction(async () => 'first');
      // Second nested transaction
      await tenantAwarePool.withTransaction(async () => 'second');

      expect(mockClient.query).toHaveBeenCalledWith('SAVEPOINT sp_1');
      expect(mockClient.query).toHaveBeenCalledWith('RELEASE SAVEPOINT sp_1');
      expect(mockClient.query).toHaveBeenCalledWith('SAVEPOINT sp_2');
      expect(mockClient.query).toHaveBeenCalledWith('RELEASE SAVEPOINT sp_2');
    });

    it('should ROLLBACK on error in top-level withTransaction()', async () => {
      mockStore.getActiveConnection.mockReturnValue(undefined);

      await expect(
        tenantAwarePool.withTransaction(async () => {
          throw new Error('top-level error');
        }),
      ).rejects.toThrow('top-level error');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      const commitCalls = mockClient.query.mock.calls.filter(
        (call: unknown[]) => call[0] === 'COMMIT',
      );
      expect(commitCalls).toHaveLength(0);
    });
  });

  describe('connection tracking', () => {
    it('should increment tracker on getConnection()', async () => {
      expect(connectionTracker.activeCount).toBe(0);
      await tenantAwarePool.getConnection();
      expect(connectionTracker.activeCount).toBe(1);
    });

    it('should decrement tracker on release()', async () => {
      const connection = await tenantAwarePool.getConnection();
      expect(connectionTracker.activeCount).toBe(1);
      await connection.release();
      expect(connectionTracker.activeCount).toBe(0);
    });

    it('should decrement tracker on rollback()', async () => {
      const connection = await tenantAwarePool.getConnection();
      expect(connectionTracker.activeCount).toBe(1);
      await connection.rollback();
      expect(connectionTracker.activeCount).toBe(0);
    });

    it('should not double-decrement on idempotent release()', async () => {
      const connection = await tenantAwarePool.getConnection();
      await connection.release();
      await connection.release(); // no-op
      expect(connectionTracker.activeCount).toBe(0);
    });

    it('should track multiple connections independently', async () => {
      const conn1 = await tenantAwarePool.getConnection();
      const conn2 = await tenantAwarePool.getConnection();
      expect(connectionTracker.activeCount).toBe(2);

      await conn1.release();
      expect(connectionTracker.activeCount).toBe(1);

      await conn2.rollback();
      expect(connectionTracker.activeCount).toBe(0);
    });

    it('should decrement tracker on withConnection() success', async () => {
      await tenantAwarePool.withConnection(async () => 'result');
      expect(connectionTracker.activeCount).toBe(0);
    });

    it('should decrement tracker on withConnection() error', async () => {
      await expect(
        tenantAwarePool.withConnection(async () => {
          throw new Error('fail');
        }),
      ).rejects.toThrow('fail');
      expect(connectionTracker.activeCount).toBe(0);
    });
  });
});

