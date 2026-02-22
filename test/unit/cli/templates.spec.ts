import {
  renderConfigTemplate,
  ConfigTemplateOptions,
} from '../../../src/cli/templates/config.template';
import {
  renderRlsSetupMigration,
  renderMigrationTemplate,
} from '../../../src/cli/templates/migration.template';
import { renderTypeormSetupTemplate } from '../../../src/cli/templates/typeorm-setup.template';
import { renderPrismaSetupTemplate } from '../../../src/cli/templates/prisma-setup.template';
import { renderDrizzleSetupTemplate } from '../../../src/cli/templates/drizzle-setup.template';

describe('CLI Templates', () => {
  describe('renderConfigTemplate', () => {
    const baseOptions: ConfigTemplateOptions = {
      resolverType: 'header',
      ormAdapter: 'none',
      sessionVariable: 'app.current_tenant',
      strategy: 'rls',
    };

    it('should render a valid config with header resolver', () => {
      const result = renderConfigTemplate(baseOptions);
      expect(result).toContain("import { TenantModule } from '@juanomorello/nest-tenant'");
      expect(result).toContain("type: 'header'");
      expect(result).toContain("headerName: 'x-tenant-id'");
      expect(result).toContain("sessionVariable: 'app.current_tenant'");
      expect(result).not.toContain("strategy: 'schema'");
    });

    it('should render config with JWT resolver', () => {
      const result = renderConfigTemplate({ ...baseOptions, resolverType: 'jwt' });
      expect(result).toContain("type: 'jwt'");
      expect(result).toContain("claimKey: 'tenantId'");
    });

    it('should render config with subdomain resolver', () => {
      const result = renderConfigTemplate({ ...baseOptions, resolverType: 'subdomain' });
      expect(result).toContain("type: 'subdomain'");
      expect(result).toContain('position: 0');
    });

    it('should render config with custom resolver', () => {
      const result = renderConfigTemplate({ ...baseOptions, resolverType: 'custom' });
      expect(result).toContain("type: 'custom'");
      expect(result).toContain('resolver:');
    });

    it('should include TypeORM import and module when adapter is typeorm', () => {
      const result = renderConfigTemplate({ ...baseOptions, ormAdapter: 'typeorm' });
      expect(result).toContain("import { TenantTypeOrmModule }");
      expect(result).toContain('TenantTypeOrmModule.forRoot');
    });

    it('should include Prisma import and module when adapter is prisma', () => {
      const result = renderConfigTemplate({ ...baseOptions, ormAdapter: 'prisma' });
      expect(result).toContain("import { TenantPrismaModule }");
      expect(result).toContain('TenantPrismaModule.forRoot');
    });

    it('should include Drizzle import and module when adapter is drizzle', () => {
      const result = renderConfigTemplate({ ...baseOptions, ormAdapter: 'drizzle' });
      expect(result).toContain("import { TenantDrizzleModule }");
      expect(result).toContain('TenantDrizzleModule.forRoot');
    });

    it('should include schema strategy when selected', () => {
      const result = renderConfigTemplate({ ...baseOptions, strategy: 'schema' });
      expect(result).toContain("strategy: 'schema'");
    });

    it('should use custom session variable', () => {
      const result = renderConfigTemplate({
        ...baseOptions,
        sessionVariable: 'myapp.tenant',
      });
      expect(result).toContain("sessionVariable: 'myapp.tenant'");
    });
  });

  describe('renderRlsSetupMigration', () => {
    it('should include the session variable in the migration', () => {
      const result = renderRlsSetupMigration({
        sessionVariable: 'app.current_tenant',
      });
      expect(result).toContain('app.current_tenant');
      expect(result).toContain('RLS Setup Migration');
      expect(result).toContain('ENABLE ROW LEVEL SECURITY');
      expect(result).toContain('CREATE POLICY');
    });

    it('should use custom session variable', () => {
      const result = renderRlsSetupMigration({
        sessionVariable: 'custom.var',
      });
      expect(result).toContain('custom.var');
    });
  });

  describe('renderMigrationTemplate', () => {
    it('should include the migration name', () => {
      const result = renderMigrationTemplate('add_orders_rls');
      expect(result).toContain('Migration: add_orders_rls');
      expect(result).toContain('ENABLE ROW LEVEL SECURITY');
      expect(result).toContain('CREATE POLICY');
    });
  });

  describe('ORM setup templates', () => {
    it('should render TypeORM setup template', () => {
      const result = renderTypeormSetupTemplate();
      expect(result).toContain('TenantTypeOrmModule');
      expect(result).toContain("type: 'postgres'");
      expect(result).toContain('entities');
    });

    it('should render Prisma setup template', () => {
      const result = renderPrismaSetupTemplate();
      expect(result).toContain('TenantPrismaModule');
      expect(result).toContain('PrismaClient');
    });

    it('should render Drizzle setup template', () => {
      const result = renderDrizzleSetupTemplate();
      expect(result).toContain('TenantDrizzleModule');
      expect(result).toContain('schema');
    });
  });
});

