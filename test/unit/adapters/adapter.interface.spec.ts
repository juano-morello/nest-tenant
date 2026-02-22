import { TenantOrmAdapter } from '../../../src/adapters/adapter.interface';

/**
 * Mock ORM client type for testing.
 */
interface MockClient {
  query(sql: string): Promise<string>;
}

/**
 * Full implementation of TenantOrmAdapter with onDestroy.
 */
class MockAdapter implements TenantOrmAdapter<MockClient> {
  public destroyed = false;

  async withClient<T>(callback: (client: MockClient) => Promise<T>): Promise<T> {
    const client: MockClient = {
      query: async (sql: string) => `result: ${sql}`,
    };
    return callback(client);
  }

  async onDestroy(): Promise<void> {
    this.destroyed = true;
  }
}

/**
 * Minimal implementation without onDestroy (verifies it's optional).
 */
class MinimalAdapter implements TenantOrmAdapter<MockClient> {
  async withClient<T>(callback: (client: MockClient) => Promise<T>): Promise<T> {
    const client: MockClient = {
      query: async (sql: string) => `minimal: ${sql}`,
    };
    return callback(client);
  }
}

describe('TenantOrmAdapter interface', () => {
  describe('withClient', () => {
    it('should pass the client to the callback and return the result', async () => {
      const adapter = new MockAdapter();

      const result = await adapter.withClient(async (client) => {
        return client.query('SELECT 1');
      });

      expect(result).toBe('result: SELECT 1');
    });

    it('should propagate errors from the callback', async () => {
      const adapter = new MockAdapter();

      await expect(
        adapter.withClient(async () => {
          throw new Error('callback error');
        }),
      ).rejects.toThrow('callback error');
    });

    it('should support different return types via generics', async () => {
      const adapter = new MockAdapter();

      const numberResult = await adapter.withClient(async () => 42);
      expect(numberResult).toBe(42);

      const objectResult = await adapter.withClient(async () => ({ key: 'value' }));
      expect(objectResult).toEqual({ key: 'value' });

      const arrayResult = await adapter.withClient(async () => [1, 2, 3]);
      expect(arrayResult).toEqual([1, 2, 3]);
    });
  });

  describe('onDestroy', () => {
    it('should be callable on a full implementation', async () => {
      const adapter = new MockAdapter();
      expect(adapter.destroyed).toBe(false);

      await adapter.onDestroy();

      expect(adapter.destroyed).toBe(true);
    });

    it('should be optional (minimal implementation compiles and works)', async () => {
      const adapter: TenantOrmAdapter<MockClient> = new MinimalAdapter();

      // onDestroy is optional — should be undefined on minimal implementation
      expect(adapter.onDestroy).toBeUndefined();

      // withClient still works
      const result = await adapter.withClient(async (client) => client.query('test'));
      expect(result).toBe('minimal: test');
    });
  });

  describe('type safety', () => {
    it('should enforce the generic client type', async () => {
      // This test verifies that the adapter is properly typed.
      // A MockAdapter only accepts MockClient callbacks.
      const adapter = new MockAdapter();

      const result = await adapter.withClient(async (client: MockClient) => {
        // TypeScript ensures `client` has the `query` method
        return client.query('typed query');
      });

      expect(result).toBe('result: typed query');
    });
  });
});

