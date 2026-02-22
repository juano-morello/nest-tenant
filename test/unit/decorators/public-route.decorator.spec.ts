import 'reflect-metadata';
import { PUBLIC_ROUTE_KEY } from '../../../src/constants';
import { PublicRoute } from '../../../src/decorators/public-route.decorator';

describe('PublicRoute decorator', () => {
  it('should set PUBLIC_ROUTE_KEY metadata to true', () => {
    class TestController {
      @PublicRoute()
      handler() {}
    }

    const metadata = Reflect.getMetadata(
      PUBLIC_ROUTE_KEY,
      TestController.prototype.handler,
    );
    expect(metadata).toBe(true);
  });
});

