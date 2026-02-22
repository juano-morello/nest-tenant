import { BypassService } from '../../../src/session/bypass.service';
import { TENANT_BYPASS } from '../../../src/events/tenant.events';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';

describe('BypassService', () => {
  let mockClient: any;
  let mockPool: any;
  let mockStore: any;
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
});

