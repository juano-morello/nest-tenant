import { TenantContext } from '../../../src/context/tenant-context.service';
import { TenantStore } from '../../../src/context/tenant-store';
import { TenantAwarePool } from '../../../src/session/tenant-aware-pool';
import { BypassService } from '../../../src/session/bypass.service';
import { TenantScopedConnection } from '../../../src/interfaces/tenant-scoped-connection.interface';
import { PoolClient } from 'pg';

describe('TenantContext', () => {
  let context: TenantContext;
  let store: jest.Mocked<Pick<TenantStore, 'getId' | 'getIdOrNull' | 'hasTenant'>>;
  let pool: jest.Mocked<Pick<TenantAwarePool, 'getConnection' | 'withConnection' | 'withTransaction'>>;
  let bypass: jest.Mocked<Pick<BypassService, 'getConnection' | 'withBypassConnection'>>;

  beforeEach(() => {
    store = {
      getId: jest.fn(),
      getIdOrNull: jest.fn(),
      hasTenant: jest.fn(),
    };

    pool = {
      getConnection: jest.fn(),
      withConnection: jest.fn(),
      withTransaction: jest.fn(),
    };

    bypass = {
      getConnection: jest.fn(),
      withBypassConnection: jest.fn(),
    };

    context = new TenantContext(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      store as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      pool as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      bypass as any,
    );
  });

  it('should delegate getId() to TenantStore', () => {
    store.getId.mockReturnValue('tenant-abc');

    const result = context.getId();

    expect(result).toBe('tenant-abc');
    expect(store.getId).toHaveBeenCalledTimes(1);
  });

  it('should delegate getIdOrNull() to TenantStore', () => {
    store.getIdOrNull.mockReturnValue(null);

    const result = context.getIdOrNull();

    expect(result).toBeNull();
    expect(store.getIdOrNull).toHaveBeenCalledTimes(1);
  });

  it('should delegate hasTenant() to TenantStore', () => {
    store.hasTenant.mockReturnValue(true);

    const result = context.hasTenant();

    expect(result).toBe(true);
    expect(store.hasTenant).toHaveBeenCalledTimes(1);
  });

  it('should delegate getConnection() to TenantAwarePool', async () => {
    const mockConnection = {
      query: jest.fn(),
      release: jest.fn(),
      client: {} as PoolClient,
      tenantId: 'tenant-abc',
    } as unknown as TenantScopedConnection;

    pool.getConnection.mockResolvedValue(mockConnection);

    const result = await context.getConnection();

    expect(result).toBe(mockConnection);
    expect(pool.getConnection).toHaveBeenCalledTimes(1);
  });

  it('should delegate getBypassConnection() to BypassService', async () => {
    const mockClient = {} as PoolClient;
    bypass.getConnection.mockResolvedValue(mockClient);

    const result = await context.getBypassConnection();

    expect(result).toBe(mockClient);
    expect(bypass.getConnection).toHaveBeenCalledTimes(1);
  });

  it('should delegate withConnection() to TenantAwarePool', async () => {
    const callback = jest.fn().mockResolvedValue('result');
    pool.withConnection.mockResolvedValue('result');

    const result = await context.withConnection(callback);

    expect(result).toBe('result');
    expect(pool.withConnection).toHaveBeenCalledTimes(1);
    expect(pool.withConnection).toHaveBeenCalledWith(callback);
  });

  it('should delegate withBypassConnection() to BypassService', async () => {
    const callback = jest.fn().mockResolvedValue('bypass-result');
    bypass.withBypassConnection.mockResolvedValue('bypass-result');

    const result = await context.withBypassConnection(callback);

    expect(result).toBe('bypass-result');
    expect(bypass.withBypassConnection).toHaveBeenCalledTimes(1);
    expect(bypass.withBypassConnection).toHaveBeenCalledWith(callback);
  });

  it('should delegate withTransaction() to TenantAwarePool.withTransaction()', async () => {
    const callback = jest.fn().mockResolvedValue('tx-result');
    pool.withTransaction.mockResolvedValue('tx-result');

    const result = await context.withTransaction(callback);

    expect(result).toBe('tx-result');
    expect(pool.withTransaction).toHaveBeenCalledTimes(1);
    expect(pool.withTransaction).toHaveBeenCalledWith(callback);
  });
});

