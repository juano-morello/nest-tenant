import { Pool, PoolClient } from 'pg';
import { Reflector } from '@nestjs/core';
import { ModuleRef } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TenantStore } from '../../src/context/tenant-store';
import { SessionManager } from '../../src/session/session-manager';
import { TenantScopedConnection } from '../../src/interfaces/tenant-scoped-connection.interface';
import { TenantResolver } from '../../src/interfaces/tenant-resolver.interface';

/**
 * Creates a typed mock of TenantStore with all public methods stubbed.
 */
export function createMockTenantStore(): jest.Mocked<
  Pick<
    TenantStore,
    | 'getId'
    | 'getIdOrNull'
    | 'hasTenant'
    | 'setBypass'
    | 'setBypassMetadata'
    | 'isBypassActive'
    | 'getRequestId'
    | 'setActiveConnection'
    | 'getActiveConnection'
  >
> {
  return {
    getId: jest.fn().mockReturnValue('tenant-abc'),
    getIdOrNull: jest.fn().mockReturnValue('tenant-abc'),
    hasTenant: jest.fn().mockReturnValue(true),
    setBypass: jest.fn(),
    setBypassMetadata: jest.fn(),
    isBypassActive: jest.fn().mockReturnValue(false),
    getRequestId: jest.fn().mockReturnValue('req-123'),
    setActiveConnection: jest.fn(),
    getActiveConnection: jest.fn().mockReturnValue(undefined),
  };
}

/**
 * Creates a typed mock of pg.Pool with connect() stubbed.
 * The connect() mock resolves to the provided mockClient, or a default mock client.
 */
export function createMockPool(
  mockClient?: { query: jest.Mock; release: jest.Mock },
): jest.Mocked<Pick<Pool, 'connect'>> {
  const client = mockClient ?? createMockPoolClient();
  return {
    connect: jest.fn().mockResolvedValue(client),
  };
}

/**
 * Creates a typed mock of pg.PoolClient with query() and release() stubbed.
 */
export function createMockPoolClient(): { query: jest.Mock; release: jest.Mock; processID: number } {
  return {
    query: jest.fn().mockResolvedValue({}),
    release: jest.fn(),
    processID: 12345,
  };
}

/**
 * Creates a typed mock of EventEmitter2 with emit() stubbed.
 */
export function createMockEventEmitter(): jest.Mocked<Pick<EventEmitter2, 'emit'>> {
  return {
    emit: jest.fn(),
  };
}

/**
 * Creates a typed mock of Reflector with get() and getAllAndOverride() stubbed.
 */
export function createMockReflector(): jest.Mocked<Pick<Reflector, 'get' | 'getAllAndOverride'>> {
  return {
    get: jest.fn().mockReturnValue(false),
    getAllAndOverride: jest.fn().mockReturnValue(false),
  };
}

/**
 * Creates a typed mock of SessionManager with setTenant() and sessionVariable stubbed.
 */
export function createMockSessionManager(): jest.Mocked<
  Pick<SessionManager, 'setTenant' | 'sessionVariable'>
> {
  return {
    setTenant: jest.fn().mockResolvedValue(undefined),
    sessionVariable: 'app.current_tenant',
  } as jest.Mocked<Pick<SessionManager, 'setTenant' | 'sessionVariable'>>;
}

/**
 * Creates a typed mock of TenantScopedConnection.
 */
export function createMockTenantScopedConnection(
  tenantId = 'tenant-abc',
): jest.Mocked<TenantScopedConnection> {
  return {
    query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    release: jest.fn().mockResolvedValue(undefined),
    rollback: jest.fn().mockResolvedValue(undefined),
    client: createMockPoolClient() as unknown as PoolClient,
    tenantId,
  } as jest.Mocked<TenantScopedConnection>;
}

/**
 * Creates a typed mock of TenantResolver.
 */
export function createMockResolver(): jest.Mocked<TenantResolver> {
  return {
    resolve: jest.fn(),
  };
}

/**
 * Creates a typed mock of ModuleRef with get() stubbed.
 */
export function createMockModuleRef(): jest.Mocked<Pick<ModuleRef, 'get'>> {
  return {
    get: jest.fn(),
  };
}

