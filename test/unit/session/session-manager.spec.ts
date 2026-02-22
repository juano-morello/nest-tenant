import { SessionManager } from '../../../src/session/session-manager';
import { TenantSessionError } from '../../../src/errors/tenant-session.error';
import { TenantModuleOptions } from '../../../src/interfaces/tenant-module-options.interface';

describe('SessionManager', () => {
  const createOptions = (
    sessionVariable?: string,
    overrides?: Partial<TenantModuleOptions['database']>,
  ): TenantModuleOptions => ({
    resolver: { type: 'header' },
    database: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      pool: {} as any,
      sessionVariable,
      ...overrides,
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

  // ─── Tenant ID length validation ────────────────────────────────

  it('should throw when tenant ID exceeds default max length (256)', async () => {
    const manager = new SessionManager(createOptions());
    const client = createMockClient();
    const longId = 'a'.repeat(257);

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, longId),
    ).rejects.toThrow(TenantSessionError);
  });

  it('should accept tenant ID at exactly the default max length (256)', async () => {
    const manager = new SessionManager(createOptions());
    const client = createMockClient();
    const exactId = 'a'.repeat(256);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await manager.setTenant(client as any, exactId);
    expect(client.query).toHaveBeenCalled();
  });

  it('should throw when tenant ID exceeds custom max length', async () => {
    const manager = new SessionManager(
      createOptions(undefined, { maxTenantIdLength: 10 }),
    );
    const client = createMockClient();

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, 'a'.repeat(11)),
    ).rejects.toThrow(TenantSessionError);
  });

  it('should accept tenant ID at exactly the custom max length', async () => {
    const manager = new SessionManager(
      createOptions(undefined, { maxTenantIdLength: 10 }),
    );
    const client = createMockClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await manager.setTenant(client as any, 'a'.repeat(10));
    expect(client.query).toHaveBeenCalled();
  });

  it('should throw at construction when maxTenantIdLength is 0', () => {
    expect(
      () => new SessionManager(createOptions(undefined, { maxTenantIdLength: 0 })),
    ).toThrow(/maxTenantIdLength must be greater than 0/);
  });

  it('should throw at construction when maxTenantIdLength is negative', () => {
    expect(
      () => new SessionManager(createOptions(undefined, { maxTenantIdLength: -1 })),
    ).toThrow(/maxTenantIdLength must be greater than 0/);
  });

  // ─── Custom tenant ID validator ─────────────────────────────────

  it('should reject tenant ID when custom validator returns false', async () => {
    const manager = new SessionManager(
      createOptions(undefined, { tenantIdValidator: () => false }),
    );
    const client = createMockClient();

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, 'tenant-abc'),
    ).rejects.toThrow(TenantSessionError);
  });

  it('should accept tenant ID when custom validator returns true', async () => {
    const manager = new SessionManager(
      createOptions(undefined, { tenantIdValidator: () => true }),
    );
    const client = createMockClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await manager.setTenant(client as any, 'tenant-abc');
    expect(client.query).toHaveBeenCalled();
  });

  it('should wrap validator exceptions in TenantSessionError', async () => {
    const manager = new SessionManager(
      createOptions(undefined, {
        tenantIdValidator: () => {
          throw new Error('validator boom');
        },
      }),
    );
    const client = createMockClient();

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, 'tenant-abc'),
    ).rejects.toThrow(TenantSessionError);

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, 'tenant-abc'),
    ).rejects.toThrow(/validator boom/);
  });

  it('should pass tenant ID to custom validator', async () => {
    const validator = jest.fn().mockReturnValue(true);
    const manager = new SessionManager(
      createOptions(undefined, { tenantIdValidator: validator }),
    );
    const client = createMockClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await manager.setTenant(client as any, 'tenant-xyz');
    expect(validator).toHaveBeenCalledWith('tenant-xyz');
  });

  it('should validate length before custom validator', async () => {
    const validator = jest.fn().mockReturnValue(true);
    const manager = new SessionManager(
      createOptions(undefined, {
        maxTenantIdLength: 5,
        tenantIdValidator: validator,
      }),
    );
    const client = createMockClient();

    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manager.setTenant(client as any, 'too-long-id'),
    ).rejects.toThrow(TenantSessionError);

    // Validator should NOT have been called since length check fails first
    expect(validator).not.toHaveBeenCalled();
  });
});

