import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { TenantModule } from '../../src';
import { getAppUserPool, getSuperuserPool } from './test-utils/postgres-container';
import { cleanAndReseed } from './test-utils/cleanup';
import { TestController } from './test-utils/test-app.module';
import { TENANT_A } from './test-utils/seed-tenants';

describe('E2E HTTP Lifecycle', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TenantModule.forRoot({
          resolver: { type: 'header' },
          database: {
            pool: getAppUserPool(),
            sessionVariable: 'app.current_tenant',
          },
        }),
      ],
      controllers: [TestController],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    await cleanAndReseed(getSuperuserPool());
  });

  it('should return 403 when x-tenant-id header is missing', async () => {
    const res = await request(app.getHttpServer())
      .get('/items')
      .expect(403);

    expect(res.body.message).toBeDefined();
  });

  it('should return tenant-scoped data with valid header', async () => {
    const res = await request(app.getHttpServer())
      .get('/items')
      .set('x-tenant-id', TENANT_A)
      .expect(200);

    expect(res.body).toHaveLength(2);
    for (const item of res.body) {
      expect(item.tenant_id).toBe(TENANT_A);
    }
  });

  it('should allow public routes without tenant header', async () => {
    const res = await request(app.getHttpServer())
      .get('/items/health')
      .expect(200);

    expect(res.body).toEqual({ status: 'ok' });
  });

  it('should handle forRootAsync() with factory', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TenantModule.forRootAsync({
          useFactory: () => ({
            resolver: { type: 'header' as const },
            database: {
              pool: getAppUserPool(),
              sessionVariable: 'app.current_tenant',
            },
          }),
        }),
      ],
      controllers: [TestController],
    }).compile();

    const asyncApp = moduleRef.createNestApplication();
    await asyncApp.init();

    try {
      const res = await request(asyncApp.getHttpServer())
        .get('/items')
        .set('x-tenant-id', TENANT_A)
        .expect(200);

      expect(res.body).toHaveLength(2);
      for (const item of res.body) {
        expect(item.tenant_id).toBe(TENANT_A);
      }
    } finally {
      await asyncApp.close();
    }
  });
});

