import * as fs from 'fs/promises';
import * as path from 'path';
import { runMigrationCommand } from '../../../src/cli/commands/migration.command';

jest.mock('fs/promises');

const mockFs = fs as jest.Mocked<typeof fs>;

describe('runMigrationCommand', () => {
  const originalCwd = process.cwd;

  beforeEach(() => {
    jest.clearAllMocks();
    process.cwd = jest.fn().mockReturnValue('/test/project');
    mockFs.mkdir.mockResolvedValue(undefined);
    mockFs.writeFile.mockResolvedValue(undefined);
    jest.spyOn(console, 'log').mockImplementation();
  });

  afterEach(() => {
    process.cwd = originalCwd;
    jest.restoreAllMocks();
  });

  it('should create migrations directory', async () => {
    await runMigrationCommand('add-orders-rls');
    expect(mockFs.mkdir).toHaveBeenCalledWith(
      path.join('/test/project', 'migrations'),
      { recursive: true },
    );
  });

  it('should generate a file with timestamp prefix', async () => {
    await runMigrationCommand('add-orders-rls');
    const writeCall = mockFs.writeFile.mock.calls[0];
    const filePath = writeCall[0] as string;
    // Should match pattern: /test/project/migrations/YYYYMMDDHHMMSS_add-orders-rls.sql
    expect(filePath).toMatch(
      /\/test\/project\/migrations\/\d{14}_add-orders-rls\.sql$/,
    );
  });

  it('should sanitize migration name', async () => {
    await runMigrationCommand('add orders/rls');
    const writeCall = mockFs.writeFile.mock.calls[0];
    const filePath = writeCall[0] as string;
    expect(filePath).toMatch(/_add_orders_rls\.sql$/);
  });

  it('should write migration content with the name', async () => {
    await runMigrationCommand('test-migration');
    const writeCall = mockFs.writeFile.mock.calls[0];
    const content = writeCall[1] as string;
    expect(content).toContain('Migration: test-migration');
    expect(content).toContain('ENABLE ROW LEVEL SECURITY');
  });
});

