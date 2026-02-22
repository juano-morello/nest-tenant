import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { TenantModule } from '../../src';
import { getAppUserPool, getSuperuserPool } from './test-utils/postgres-container';
import { cleanAndReseed } from './test-utils/cleanup';
import { TestController } from './test-utils/test-app.module';
import { TENANT_A, TENANT_B, TENANT_C } from './test-utils/seed-tenants';

describe('Concurrent Requests', () => {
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

  it('should isolate 50 concurrent requests across 3 tenants', async () => {
    const tenants = [TENANT_A, TENANT_B, TENANT_C];
    const expectedCounts: Record<string, number> = {
      [TENANT_A]: 2,
      [TENANT_B]: 1,
      [TENANT_C]: 3,
    };

    // Fire 50 requests in batches of 10 to avoid overwhelming the test server
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const allResults: Array<{ tenantId: string; items: any[] }> = [];
    const BATCH_SIZE = 10;
    const TOTAL = 50;

    for (let batch = 0; batch < TOTAL; batch += BATCH_SIZE) {
      const batchResults = await Promise.all(
        Array.from({ length: Math.min(BATCH_SIZE, TOTAL - batch) }, (_, i) => {
          const idx = batch + i;
          const tenantId = tenants[idx % 3];
          return request(app.getHttpServer())
            .get('/items')
            .set('x-tenant-id', tenantId)
            .expect(200)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .then((res: any) => ({ tenantId, items: res.body }));
        }),
      );
      allResults.push(...batchResults);
    }

    expect(allResults).toHaveLength(TOTAL);
    for (const { tenantId, items } of allResults) {
      expect(items).toHaveLength(expectedCounts[tenantId]);
      for (const item of items) {
        expect(item.tenant_id).toBe(tenantId);
      }
    }
  });

  it('should handle 100 rapid sequential requests without context leakage', async () => {
    const tenants = [TENANT_A, TENANT_B];
    const expectedCounts: Record<string, number> = {
      [TENANT_A]: 2,
      [TENANT_B]: 1,
    };

    for (let i = 0; i < 100; i++) {
      const tenantId = tenants[i % 2];
      const res = await request(app.getHttpServer())
        .get('/items')
        .set('x-tenant-id', tenantId)
        .expect(200);

      expect(res.body).toHaveLength(expectedCounts[tenantId]);
      for (const item of res.body) {
        expect(item.tenant_id).toBe(tenantId);
      }
    }
  });
});

