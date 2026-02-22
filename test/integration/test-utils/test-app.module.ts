import { Controller, Get } from '@nestjs/common';
import {
  TenantContext,
  CurrentTenant,
  PublicRoute,
  BypassRLS,
} from '../../../src';

@Controller('items')
export class TestController {
  constructor(private readonly tenantContext: TenantContext) {}

  @Get()
  async findAll(@CurrentTenant() _tenantId: string) {
    return this.tenantContext.withConnection(async (conn) => {
      const result = await conn.query('SELECT * FROM test_items');
      return result.rows;
    });
  }

  @PublicRoute()
  @Get('health')
  health() {
    return { status: 'ok' };
  }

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
}

// Tests create the app dynamically with the correct pool reference.

