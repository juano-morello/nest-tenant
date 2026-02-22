import { Test } from '@nestjs/testing';
import { INestApplication, Controller, Get } from '@nestjs/common';
import request from 'supertest';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  TenantModule,
  TenantContext,
  CurrentTenant,
  BypassRLS,
  TENANT_BYPASS,
} from '../../src';
import { getSuperuserPool } from './test-utils/postgres-container';
import { cleanAndReseed } from './test-utils/cleanup';
import { TENANT_A } from './test-utils/seed-tenants';

// Controller for bypass tests — uses superuser pool (table owner bypasses RLS)
@Controller('items')
class BypassTestController {
  constructor(private readonly tenantContext: TenantContext) {}

  @BypassRLS()
  @Get('admin/all')
  async adminAll(@CurrentTenant() _tenantId: string) {
    const client = await this.tenantContext.getBypassConnection();
    try {
      const result = await client.query('SELECT * FROM test_items');
      return result.rows;
    } finally {
      client.release();
    }
  }

  @Get('no-bypass')
  async noBypas(@CurrentTenant() _tenantId: string) {
    // This endpoint does NOT have @BypassRLS() but tries to get bypass connection
    const client = await this.tenantContext.getBypassConnection();
    try {
      const result = await client.query('SELECT * FROM test_items');
      return result.rows;
    } finally {
      client.release();
    }
  }
}

describe('Bypass RLS', () => {
  let app: INestApplication;
  let eventEmitter: EventEmitter2;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TenantModule.forRoot({
          resolver: { type: 'header' },
          database: {
            // Use superuser pool — table owner bypasses RLS
            pool: getSuperuserPool(),
            sessionVariable: 'app.current_tenant',
          },
        }),
      ],
      controllers: [BypassTestController],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    eventEmitter = moduleRef.get(EventEmitter2);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await cleanAndReseed(getSuperuserPool());
  });

  it('should return ALL tenant rows via bypass connection', async () => {
    const res = await request(app.getHttpServer())
      .get('/items/admin/all')
      .set('x-tenant-id', TENANT_A)
      .expect(200);

    // Superuser bypasses RLS — should see all 6 items
    expect(res.body).toHaveLength(6);
  });

  it('should emit tenant.bypass audit event', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const events: any[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const listener = (event: any) => events.push(event);
    eventEmitter.on(TENANT_BYPASS, listener);

    try {
      await request(app.getHttpServer())
        .get('/items/admin/all')
        .set('x-tenant-id', TENANT_A)
        .expect(200);

      // Two events: one from BypassRLSInterceptor (with className/method),
      // one from BypassService (with 'unknown' className/method)
      expect(events.length).toBeGreaterThanOrEqual(1);

      // The interceptor event has the correct metadata
      const interceptorEvent = events.find(
        (e) => e.className === 'BypassTestController',
      );
      expect(interceptorEvent).toMatchObject({
        tenantId: TENANT_A,
        method: 'adminAll',
        className: 'BypassTestController',
        requestId: expect.any(String),
        timestamp: expect.any(Date),
      });
    } finally {
      eventEmitter.removeListener(TENANT_BYPASS, listener);
    }
  });

  it('should throw when getBypassConnection() called without @BypassRLS()', async () => {
    // Without @BypassRLS(), the bypass service throws, NestJS returns 500
    await request(app.getHttpServer())
      .get('/items/no-bypass')
      .set('x-tenant-id', TENANT_A)
      .expect(500);
  });
});

