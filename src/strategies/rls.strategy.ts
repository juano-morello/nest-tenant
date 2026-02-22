import { PoolClient } from 'pg';
import { TenantIsolationStrategy } from './strategy.interface';
import { SessionManager } from '../session/session-manager';

/**
 * Row-Level Security isolation strategy.
 *
 * Delegates to {@link SessionManager.setTenant} which executes:
 * ```sql
 * SELECT set_config('app.current_tenant', $tenantId, true)
 * ```
 *
 * This is the default strategy and preserves backward compatibility
 * with the original library behavior.
 */
export class RlsStrategy implements TenantIsolationStrategy {
  readonly name = 'rls';

  constructor(private readonly sessionManager: SessionManager) {}

  async applyIsolation(client: PoolClient, tenantId: string): Promise<void> {
    await this.sessionManager.setTenant(client, tenantId);
  }
}

