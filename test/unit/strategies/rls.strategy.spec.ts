import { PoolClient } from 'pg';
import { RlsStrategy } from '../../../src/strategies/rls.strategy';
import { SessionManager } from '../../../src/session/session-manager';
import { createMockPoolClient, createMockSessionManager } from '../../test-utils/mock-factories';

describe('RlsStrategy', () => {
  let strategy: RlsStrategy;
  let mockSessionManager: ReturnType<typeof createMockSessionManager>;
  let mockClient: ReturnType<typeof createMockPoolClient>;

  beforeEach(() => {
    mockSessionManager = createMockSessionManager();
    strategy = new RlsStrategy(mockSessionManager as unknown as SessionManager);
    mockClient = createMockPoolClient();
  });

  it('should have name "rls"', () => {
    expect(strategy.name).toBe('rls');
  });

  it('should delegate to SessionManager.setTenant()', async () => {
    await strategy.applyIsolation(mockClient as unknown as PoolClient, 'tenant-123');

    expect(mockSessionManager.setTenant).toHaveBeenCalledWith(
      mockClient,
      'tenant-123',
    );
  });

  it('should propagate errors from SessionManager', async () => {
    mockSessionManager.setTenant.mockRejectedValueOnce(
      new Error('set_config failed'),
    );

    await expect(
      strategy.applyIsolation(mockClient as unknown as PoolClient, 'tenant-123'),
    ).rejects.toThrow('set_config failed');
  });
});

