import 'reflect-metadata';
import { BYPASS_RLS_KEY } from '../../../src/constants';
import { BypassRLS } from '../../../src/decorators/bypass-rls.decorator';

describe('BypassRLS decorator', () => {
  it('should set BYPASS_RLS_KEY metadata to true', () => {
    class TestController {
      @BypassRLS()
      handler() {}
    }

    const metadata = Reflect.getMetadata(
      BYPASS_RLS_KEY,
      TestController.prototype.handler,
    );
    expect(metadata).toBe(true);
  });
});

