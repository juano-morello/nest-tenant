import { ConnectionTracker } from '../../../src/session/connection-tracker';

describe('ConnectionTracker', () => {
  let tracker: ConnectionTracker;

  beforeEach(() => {
    tracker = new ConnectionTracker();
  });

  it('should start with activeCount of 0', () => {
    expect(tracker.activeCount).toBe(0);
  });

  it('should increment activeCount', () => {
    tracker.increment();
    expect(tracker.activeCount).toBe(1);

    tracker.increment();
    expect(tracker.activeCount).toBe(2);
  });

  it('should decrement activeCount', () => {
    tracker.increment();
    tracker.increment();
    tracker.decrement();
    expect(tracker.activeCount).toBe(1);
  });

  it('should never go negative (double decrement is no-op)', () => {
    tracker.increment();
    tracker.decrement();
    tracker.decrement(); // Should be no-op
    expect(tracker.activeCount).toBe(0);
  });

  it('should not go negative when decrementing from 0', () => {
    tracker.decrement();
    expect(tracker.activeCount).toBe(0);
  });

  describe('waitForDrain()', () => {
    it('should resolve immediately when activeCount is 0', async () => {
      await expect(tracker.waitForDrain()).resolves.toBeUndefined();
    });

    it('should resolve when all connections are released', async () => {
      tracker.increment();
      tracker.increment();

      let resolved = false;
      const drainPromise = tracker.waitForDrain().then(() => {
        resolved = true;
      });

      // Not resolved yet
      await Promise.resolve(); // flush microtasks
      expect(resolved).toBe(false);

      tracker.decrement();
      await Promise.resolve();
      expect(resolved).toBe(false); // Still 1 active

      tracker.decrement();
      await drainPromise;
      expect(resolved).toBe(true);
    });

    it('should support multiple waiters', async () => {
      tracker.increment();

      let resolved1 = false;
      let resolved2 = false;

      const p1 = tracker.waitForDrain().then(() => {
        resolved1 = true;
      });
      const p2 = tracker.waitForDrain().then(() => {
        resolved2 = true;
      });

      tracker.decrement();

      await Promise.all([p1, p2]);
      expect(resolved1).toBe(true);
      expect(resolved2).toBe(true);
    });

    it('should work correctly after drain and re-increment', async () => {
      tracker.increment();

      const p1 = tracker.waitForDrain();
      tracker.decrement();
      await p1;

      // Now increment again and wait again
      tracker.increment();
      expect(tracker.activeCount).toBe(1);

      let resolved = false;
      const p2 = tracker.waitForDrain().then(() => {
        resolved = true;
      });

      tracker.decrement();
      await p2;
      expect(resolved).toBe(true);
    });
  });
});

