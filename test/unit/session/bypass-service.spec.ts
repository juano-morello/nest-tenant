import { BypassService } from '../../../src/session/bypass.service';
import { TENANT_BYPASS } from '../../../src/events/tenant.events';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';

describe('BypassService', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockClient: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockPool: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockStore: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockEventEmitter: any;

  beforeEach(() => {
    mockClient = {
      query: jest.fn().mockResolvedValue({}),
      release: jest.fn(),
    };
    mockPool = {
      connect: jest.fn().mockResolvedValue(mockClient),
    };
    mockStore = {
      isBypassActive: jest.fn().mockReturnValue(true),
      getIdOrNull: jest.fn().mockReturnValue('tenant-abc'),
      getRequestId: jest.fn().mockReturnValue('req-123'),
      getBypassMethod: jest.fn().mockReturnValue('getAllData'),
      getBypassClassName: jest.fn().mockReturnValue('AdminController'),
    };
    mockEventEmitter = {
      emit: jest.fn(),
    };
  });

  const createService = (
    bypassOptions?: { auditEnabled?: boolean },
  ): BypassService => {
    const options: TenantModuleOptions = {
      resolver: { type: 'header' },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      database: { pool: mockPool as any },
      bypass: bypassOptions,
    };
    return new BypassService(options, mockStore, mockEventEmitter);
  };

  it('should return raw PoolClient when bypass is active', async () => {
    const service = createService();
    const client = await service.getConnection();

    expect(mockPool.connect).toHaveBeenCalled();
    expect(client).toBe(mockClient);
  });

  it('should throw when bypass is not active', async () => {
    mockStore.isBypassActive.mockReturnValue(false);
    const service = createService();

    await expect(service.getConnection()).rejects.toThrow('@BypassRLS()');
  });

  it('should emit TENANT_BYPASS audit event when auditEnabled', async () => {
    const service = createService({ auditEnabled: true });
    await service.getConnection();

    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      TENANT_BYPASS,
      expect.objectContaining({
        tenantId: 'tenant-abc',
        requestId: 'req-123',
        timestamp: expect.any(Date),
      }),
    );
  });

  it('should read method/className from store for audit event', async () => {
    const service = createService({ auditEnabled: true });
    await service.getConnection();

    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      TENANT_BYPASS,
      expect.objectContaining({
        method: 'getAllData',
        className: 'AdminController',
      }),
    );
  });

  it('should fall back to "unknown" when bypass metadata is not set', async () => {
    mockStore.getBypassMethod.mockReturnValue(undefined);
    mockStore.getBypassClassName.mockReturnValue(undefined);
    const service = createService({ auditEnabled: true });
    await service.getConnection();

    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      TENANT_BYPASS,
      expect.objectContaining({
        method: 'unknown',
        className: 'unknown',
      }),
    );
  });

  it('should not emit audit event when auditEnabled is false', async () => {
    const service = createService({ auditEnabled: false });
    await service.getConnection();

    expect(mockEventEmitter.emit).not.toHaveBeenCalled();
  });

  it('should emit audit event by default (auditEnabled undefined)', async () => {
    const service = createService(undefined);
    await service.getConnection();

    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      TENANT_BYPASS,
      expect.objectContaining({
        tenantId: 'tenant-abc',
      }),
    );
  });

  describe('withBypassConnection', () => {
    it('should execute callback with a PoolClient and release it', async () => {
      const service = createService();
      const callback = jest.fn().mockResolvedValue('result');

      const result = await service.withBypassConnection(callback);

      expect(result).toBe('result');
      expect(callback).toHaveBeenCalledWith(mockClient);
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    it('should release client even when callback throws', async () => {
      const service = createService();
      const error = new Error('callback failed');
      const callback = jest.fn().mockRejectedValue(error);

      await expect(service.withBypassConnection(callback)).rejects.toThrow(
        'callback failed',
      );
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    it('should throw when bypass is not active', async () => {
      mockStore.isBypassActive.mockReturnValue(false);
      const service = createService();
      const callback = jest.fn();

      await expect(service.withBypassConnection(callback)).rejects.toThrow(
        '@BypassRLS()',
      );
      expect(callback).not.toHaveBeenCalled();
      expect(mockClient.release).not.toHaveBeenCalled();
    });
  });
});

