import { Pool } from 'pg';
import { BypassService } from '../../../src/session/bypass.service';
import { TenantStore } from '../../../src/context/tenant-store';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';
import {
  createMockPoolClient,
  createMockPool,
} from '../../test-utils/mock-factories';

describe('BypassService', () => {
  let mockClient: ReturnType<typeof createMockPoolClient>;
  let mockPool: ReturnType<typeof createMockPool>;
  let mockStore: jest.Mocked<Pick<TenantStore, 'isBypassActive'>>;

  beforeEach(() => {
    mockClient = createMockPoolClient();
    mockPool = createMockPool(mockClient);
    mockStore = {
      isBypassActive: jest.fn().mockReturnValue(true),
    };
  });

  const createService = (): BypassService => {
    const options: TenantModuleOptions = {
      resolver: { type: 'header' },
      database: { pool: mockPool as unknown as Pool },
    };
    return new BypassService(options, mockStore as unknown as TenantStore);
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

