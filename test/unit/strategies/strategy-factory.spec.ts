import { PoolClient } from 'pg';
import { RlsStrategy } from '../../../src/strategies/rls.strategy';
import { SchemaStrategy } from '../../../src/strategies/schema.strategy';
import { HybridStrategy } from '../../../src/strategies/hybrid.strategy';
import { TenantIsolationStrategy } from '../../../src/strategies/strategy.interface';
import { SessionManager } from '../../../src/session/session-manager';
import { createMockSessionManager, createMockPoolClient } from '../../test-utils/mock-factories';

describe('Strategy Factory (via direct instantiation)', () => {
  let mockSessionManager: ReturnType<typeof createMockSessionManager>;

  beforeEach(() => {
    mockSessionManager = createMockSessionManager();
  });

  it('should create RlsStrategy wrapping SessionManager', () => {
    const strategy = new RlsStrategy(mockSessionManager as unknown as SessionManager);
    expect(strategy.name).toBe('rls');
  });

  it('should create SchemaStrategy with default options', () => {
    const strategy = new SchemaStrategy();
    expect(strategy.name).toBe('schema');
  });

  it('should create SchemaStrategy with custom options', () => {
    const strategy = new SchemaStrategy({
      nameTemplate: 'org_{{tenantId}}',
      autoCreate: true,
      sharedSchema: 'shared',
    });
    expect(strategy.name).toBe('schema');
  });

  it('should accept a custom TenantIsolationStrategy', () => {
    const custom: TenantIsolationStrategy = {
      name: 'custom',
      applyIsolation: jest.fn().mockResolvedValue(undefined),
    };
    expect(custom.name).toBe('custom');
  });
});

describe('HybridStrategy', () => {
  let mockClient: ReturnType<typeof createMockPoolClient>;

  beforeEach(() => {
    mockClient = createMockPoolClient();
  });

  it('should have name "hybrid"', () => {
    const strategy = new HybridStrategy([
      { name: 'a', applyIsolation: jest.fn() },
    ]);
    expect(strategy.name).toBe('hybrid');
  });

  it('should throw if no strategies provided', () => {
    expect(() => new HybridStrategy([])).toThrow(
      'HybridStrategy requires at least one strategy.',
    );
  });

  it('should apply all strategies in order', async () => {
    const order: string[] = [];
    const strategyA: TenantIsolationStrategy = {
      name: 'a',
      applyIsolation: jest.fn(async () => { order.push('a'); }),
    };
    const strategyB: TenantIsolationStrategy = {
      name: 'b',
      applyIsolation: jest.fn(async () => { order.push('b'); }),
    };

    const hybrid = new HybridStrategy([strategyA, strategyB]);
    await hybrid.applyIsolation(mockClient as unknown as PoolClient, 'tenant-1');

    expect(order).toEqual(['a', 'b']);
    expect(strategyA.applyIsolation).toHaveBeenCalledWith(mockClient, 'tenant-1');
    expect(strategyB.applyIsolation).toHaveBeenCalledWith(mockClient, 'tenant-1');
  });

  it('should stop on first error', async () => {
    const strategyA: TenantIsolationStrategy = {
      name: 'a',
      applyIsolation: jest.fn().mockRejectedValue(new Error('fail')),
    };
    const strategyB: TenantIsolationStrategy = {
      name: 'b',
      applyIsolation: jest.fn(),
    };

    const hybrid = new HybridStrategy([strategyA, strategyB]);
    await expect(
      hybrid.applyIsolation(mockClient as unknown as PoolClient, 'tenant-1'),
    ).rejects.toThrow('fail');

    expect(strategyB.applyIsolation).not.toHaveBeenCalled();
  });
});

