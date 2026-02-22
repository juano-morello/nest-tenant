import { generateTimestamp } from '../../../src/cli/utils/timestamp';

describe('generateTimestamp', () => {
  it('should generate a timestamp in YYYYMMDDHHMMSS format', () => {
    const date = new Date(2024, 0, 15, 10, 30, 45); // Jan 15, 2024 10:30:45
    const result = generateTimestamp(date);
    expect(result).toBe('20240115103045');
  });

  it('should pad single-digit months and days', () => {
    const date = new Date(2024, 2, 5, 8, 5, 3); // Mar 5, 2024 08:05:03
    const result = generateTimestamp(date);
    expect(result).toBe('20240305080503');
  });

  it('should use current date when no argument provided', () => {
    const result = generateTimestamp();
    expect(result).toMatch(/^\d{14}$/);
  });

  it('should produce 14-character string', () => {
    const result = generateTimestamp(new Date());
    expect(result.length).toBe(14);
  });
});

