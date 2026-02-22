import { PoolClient } from 'pg';
import { TenantIsolationStrategy } from './strategy.interface';

/**
 * Hybrid isolation strategy that applies multiple strategies in sequence.
 *
 * Useful when you want both schema isolation AND RLS on the same connection,
 * e.g. `SET search_path` followed by `set_config()`.
 */
export class HybridStrategy implements TenantIsolationStrategy {
  readonly name = 'hybrid';

  constructor(
    private readonly strategies: TenantIsolationStrategy[],
  ) {
    if (strategies.length === 0) {
      throw new Error('HybridStrategy requires at least one strategy.');
    }
  }

  async applyIsolation(client: PoolClient, tenantId: string): Promise<void> {
    for (const strategy of this.strategies) {
      await strategy.applyIsolation(client, tenantId);
    }
  }
}

