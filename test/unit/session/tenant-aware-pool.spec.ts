import { TenantAwarePool } from '../../../src/session/tenant-aware-pool';
import { TenantNotFoundError } from '../../../src/errors/tenant-not-found.error';
import { TENANT_SESSION_SET } from '../../../src/events/tenant.events';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';

describe('TenantAwarePool', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockClient: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockPool: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockSessionManager: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockStore: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockEventEmitter: any;
  let options: TenantModuleOptions;
  let tenantAwarePool: TenantAwarePool;

  beforeEach(() => {
    mockClient = {
      query: jest.fn().mockResolvedValue({}),
      release: jest.fn(),
      processID: 12345,
    };
    mockPool = {
      connect: jest.fn().mockResolvedValue(mockClient),
    };
    mockSessionManager = {
      setTenant: jest.fn().mockResolvedValue(undefined),
      sessionVariable: 'app.current_tenant',
    };
    mockStore = {
      getId: jest.fn().mockReturnValue('tenant-abc'),
    };
    mockEventEmitter = {
      emit: jest.fn(),
    };
    options = {
      resolver: { type: 'header' },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      database: { pool: mockPool as any },
    };
    tenantAwarePool = new TenantAwarePool(
      options,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mockSessionManager as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mockStore as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mockEventEmitter as any,
    );
  });

  it('should acquire connection with BEGIN and set_config', async () => {
    await tenantAwarePool.getConnection();

    expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
    expect(mockSessionManager.setTenant).toHaveBeenCalledWith(
      mockClient,
      'tenant-abc',
    );
    // Verify order: BEGIN before setTenant
    const beginOrder = mockClient.query.mock.invocationCallOrder[0];
    const setTenantOrder =
      mockSessionManager.setTenant.mock.invocationCallOrder[0];
    expect(beginOrder).toBeLessThan(setTenantOrder);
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

  it('should ROLLBACK and release on set_config failure', async () => {
    mockSessionManager.setTenant.mockRejectedValueOnce(
      new Error('set_config failed'),
    );

    await expect(tenantAwarePool.getConnection()).rejects.toThrow(
      'set_config failed',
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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (call: any[]) => call[0] === 'COMMIT',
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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (call: any[]) => call[0] === 'COMMIT',
    );
    expect(commitCalls).toHaveLength(0);
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });

  it('release() should be idempotent', async () => {
    const connection = await tenantAwarePool.getConnection();

    await connection.release();
    await connection.release(); // Second call should be no-op

    const commitCalls = mockClient.query.mock.calls.filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (call: any[]) => call[0] === 'COMMIT',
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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (call: any[]) => call[0] === 'ROLLBACK',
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
});

