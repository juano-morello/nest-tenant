import { TenantStore, TenantStoreData } from '../../../src/context/tenant-store';
import { TenantNotFoundError } from '../../../src/errors/tenant-not-found.error';
import { TenantScopedConnection } from '../../../src/interfaces/tenant-scoped-connection.interface';

describe('TenantStore', () => {
  let store: TenantStore;

  beforeEach(() => {
    store = new TenantStore();
  });

  it('should return tenant ID within run() scope', () => {
    const data: TenantStoreData = { tenantId: 'tenant-abc', bypassRLS: false, requestId: 'req-1' };

    store.run(data, () => {
      expect(store.getId()).toBe('tenant-abc');
    });
  });

  it('should throw TenantNotFoundError when no context', () => {
    expect(() => store.getId()).toThrow(TenantNotFoundError);
  });

  it('should throw TenantNotFoundError when tenantId is null', () => {
    const data: TenantStoreData = { tenantId: null, bypassRLS: false, requestId: 'req-1' };

    store.run(data, () => {
      expect(() => store.getId()).toThrow(TenantNotFoundError);
    });
  });

  it('should return null from getIdOrNull() when no context', () => {
    expect(store.getIdOrNull()).toBeNull();
  });

  it('should return false from hasTenant() when no context', () => {
    expect(store.hasTenant()).toBe(false);
  });

  it('should return true from hasTenant() with tenant set', () => {
    const data: TenantStoreData = { tenantId: 'tenant-abc', bypassRLS: false, requestId: 'req-1' };

    store.run(data, () => {
      expect(store.hasTenant()).toBe(true);
    });
  });

  it('should track bypass flag via setBypass/isBypassActive', () => {
    const data: TenantStoreData = { tenantId: 'tenant-abc', bypassRLS: false, requestId: 'req-1' };

    store.run(data, () => {
      expect(store.isBypassActive()).toBe(false);
      store.setBypass(true);
      expect(store.isBypassActive()).toBe(true);
      store.setBypass(false);
      expect(store.isBypassActive()).toBe(false);
    });
  });

  it('should isolate context between concurrent runs', async () => {
    const results: string[] = [];

    await Promise.all([
      new Promise<void>((resolve) => {
        const data: TenantStoreData = { tenantId: 'tenant-A', bypassRLS: false, requestId: 'req-A' };
        store.run(data, () => {
          // Small delay to interleave with other run
          setTimeout(() => {
            results.push(store.getId());
            resolve();
          }, 10);
        });
      }),
      new Promise<void>((resolve) => {
        const data: TenantStoreData = { tenantId: 'tenant-B', bypassRLS: false, requestId: 'req-B' };
        store.run(data, () => {
          setTimeout(() => {
            results.push(store.getId());
            resolve();
          }, 5);
        });
      }),
    ]);

    expect(results).toHaveLength(2);
    expect(results).toContain('tenant-A');
    expect(results).toContain('tenant-B');
  });

  it("should return 'unknown' for requestId when no context", () => {
    expect(store.getRequestId()).toBe('unknown');
  });

  describe('activeConnection tracking', () => {
    it('should return undefined when no active connection is set', () => {
      const data: TenantStoreData = { tenantId: 'tenant-abc', bypassRLS: false, requestId: 'req-1' };

      store.run(data, () => {
        expect(store.getActiveConnection()).toBeUndefined();
      });
    });

    it('should store and retrieve active connection', () => {
      const data: TenantStoreData = { tenantId: 'tenant-abc', bypassRLS: false, requestId: 'req-1' };
      const mockConnection = { tenantId: 'tenant-abc' } as unknown as TenantScopedConnection;

      store.run(data, () => {
        store.setActiveConnection(mockConnection);
        expect(store.getActiveConnection()).toBe(mockConnection);
      });
    });

    it('should clear active connection when set to undefined', () => {
      const data: TenantStoreData = { tenantId: 'tenant-abc', bypassRLS: false, requestId: 'req-1' };
      const mockConnection = { tenantId: 'tenant-abc' } as unknown as TenantScopedConnection;

      store.run(data, () => {
        store.setActiveConnection(mockConnection);
        expect(store.getActiveConnection()).toBe(mockConnection);
        store.setActiveConnection(undefined);
        expect(store.getActiveConnection()).toBeUndefined();
      });
    });

    it('should return undefined for getActiveConnection when no context', () => {
      expect(store.getActiveConnection()).toBeUndefined();
    });

    it('should not throw when setActiveConnection is called without context', () => {
      const mockConnection = { tenantId: 'tenant-abc' } as unknown as TenantScopedConnection;
      expect(() => store.setActiveConnection(mockConnection)).not.toThrow();
    });

    it('should isolate active connection between concurrent runs', async () => {
      const connA = { tenantId: 'tenant-A' } as unknown as TenantScopedConnection;
      const connB = { tenantId: 'tenant-B' } as unknown as TenantScopedConnection;
      const results: (TenantScopedConnection | undefined)[] = [];

      await Promise.all([
        new Promise<void>((resolve) => {
          const data: TenantStoreData = { tenantId: 'tenant-A', bypassRLS: false, requestId: 'req-A' };
          store.run(data, () => {
            store.setActiveConnection(connA);
            setTimeout(() => {
              results.push(store.getActiveConnection());
              resolve();
            }, 10);
          });
        }),
        new Promise<void>((resolve) => {
          const data: TenantStoreData = { tenantId: 'tenant-B', bypassRLS: false, requestId: 'req-B' };
          store.run(data, () => {
            store.setActiveConnection(connB);
            setTimeout(() => {
              results.push(store.getActiveConnection());
              resolve();
            }, 5);
          });
        }),
      ]);

      expect(results).toHaveLength(2);
      expect(results).toContain(connA);
      expect(results).toContain(connB);
    });
  });
});

