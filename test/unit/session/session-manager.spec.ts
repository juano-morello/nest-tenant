import { SessionManager } from '../../../src/session/session-manager';
import { TenantSessionError } from '../../../src/errors/tenant-session.error';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';

describe('SessionManager', () => {
  const createOptions = (sessionVariable?: string): TenantModuleOptions => ({
    resolver: { type: 'header' },
    database: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      pool: {} as any,
      sessionVariable,
    },
  });

  const createMockClient = () => ({
    query: jest.fn().mockResolvedValue({}),
    release: jest.fn(),
  });

  it('should execute set_config with correct parameters', async () => {
    const manager = new SessionManager(createOptions());
    const client = createMockClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await manager.setTenant(client as any, 'tenant-abc');

    expect(client.query).toHaveBeenCalledWith(
      'SELECT set_config($1, $2, true)',
      ['app.current_tenant', 'tenant-abc'],
    );
  });

  it('should use custom session variable name', async () => {
    const manager = new SessionManager(createOptions('myapp.tenant'));
    const client = createMockClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await manager.setTenant(client as any, 'tenant-abc');

    expect(client.query).toHaveBeenCalledWith(
      'SELECT set_config($1, $2, true)',
      ['myapp.tenant', 'tenant-abc'],
    );
  });

  it('should throw TenantSessionError when query fails', async () => {
    const manager = new SessionManager(createOptions());
    const client = createMockClient();
    client.query.mockRejectedValue(new Error('connection lost'));

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, 'tenant-abc'),
    ).rejects.toThrow(TenantSessionError);
  });

  it('should throw on empty tenant ID', async () => {
    const manager = new SessionManager(createOptions());
    const client = createMockClient();

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, ''),
    ).rejects.toThrow(TenantSessionError);
  });

  it('should throw on whitespace-only tenant ID', async () => {
    const manager = new SessionManager(createOptions());
    const client = createMockClient();

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, '   '),
    ).rejects.toThrow(TenantSessionError);
  });

  it('should validate session variable format at construction', () => {
    expect(() => new SessionManager(createOptions('invalid'))).toThrow(
      /namespace\.name/,
    );
  });

  it('should accept valid session variable formats', () => {
    expect(
      () => new SessionManager(createOptions('app.current_tenant')),
    ).not.toThrow();
    expect(
      () => new SessionManager(createOptions('my_app.tenant_id')),
    ).not.toThrow();
    expect(
      () => new SessionManager(createOptions('_ns._var')),
    ).not.toThrow();
  });

  it('should reject session variable with special characters', () => {
    expect(
      () => new SessionManager(createOptions('app.current-tenant')),
    ).toThrow();
  });
});

