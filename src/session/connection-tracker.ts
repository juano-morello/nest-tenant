import { Injectable } from '@nestjs/common';

/**
 * Tracks the number of active TenantScopedConnection instances.
 * Used by TenantModule.onModuleDestroy() to wait for connections to drain
 * before shutting down.
 */
@Injectable()
export class ConnectionTracker {
  private _activeCount = 0;
  private _drainResolvers: Array<() => void> = [];

  /**
   * Current number of active (unreleased) connections.
   */
  get activeCount(): number {
    return this._activeCount;
  }

  /**
   * Increment the active connection count.
   * Called when a new TenantScopedConnection is acquired.
   */
  increment(): void {
    this._activeCount++;
  }

  /**
   * Decrement the active connection count.
   * Called when a TenantScopedConnection is released or rolled back.
   * No-op if count is already 0 (prevents going negative on double release).
   */
  decrement(): void {
    if (this._activeCount <= 0) return;
    this._activeCount--;
    if (this._activeCount === 0) {
      // Notify all waiters that connections have drained
      const resolvers = this._drainResolvers;
      this._drainResolvers = [];
      for (const resolve of resolvers) {
        resolve();
      }
    }
  }

  /**
   * Returns a promise that resolves when all active connections have been released.
   * If there are no active connections, resolves immediately.
   */
  waitForDrain(): Promise<void> {
    if (this._activeCount <= 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this._drainResolvers.push(resolve);
    });
  }
}

