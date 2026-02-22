import { HeaderResolver } from '../../../src/resolvers/header.resolver';
import { DEFAULT_HEADER_NAME } from '../../../src/constants';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mockRequest(headers: Record<string, any> = {}): Request {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { headers } as any;
}

describe('HeaderResolver', () => {
  it('should extract tenant ID from the default header', () => {
    const resolver = new HeaderResolver({ type: 'header' });
    const req = mockRequest({ [DEFAULT_HEADER_NAME]: 'tenant-abc' });
    expect(resolver.resolve(req)).toBe('tenant-abc');
  });

  it('should extract tenant ID from a custom header name', () => {
    const resolver = new HeaderResolver({ type: 'header', headerName: 'X-Org-Id' });
    const req = mockRequest({ 'x-org-id': 'org-123' });
    expect(resolver.resolve(req)).toBe('org-123');
  });

  it('should return null when header is missing', () => {
    const resolver = new HeaderResolver({ type: 'header' });
    const req = mockRequest({});
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null when header value is empty string', () => {
    const resolver = new HeaderResolver({ type: 'header' });
    const req = mockRequest({ [DEFAULT_HEADER_NAME]: '' });
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null when header value is whitespace only', () => {
    const resolver = new HeaderResolver({ type: 'header' });
    const req = mockRequest({ [DEFAULT_HEADER_NAME]: '   ' });
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should trim whitespace from header value', () => {
    const resolver = new HeaderResolver({ type: 'header' });
    const req = mockRequest({ [DEFAULT_HEADER_NAME]: '  tenant-abc  ' });
    expect(resolver.resolve(req)).toBe('tenant-abc');
  });

  it('should return null when header is an array (duplicate headers)', () => {
    const resolver = new HeaderResolver({ type: 'header' });
    const req = mockRequest({ [DEFAULT_HEADER_NAME]: ['a', 'b'] });
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should be case-insensitive on header name', () => {
    const resolver = new HeaderResolver({ type: 'header', headerName: 'X-Tenant-ID' });
    // Express lowercases headers, so the stored headerName is lowercase
    const req = mockRequest({ 'x-tenant-id': 'tenant-xyz' });
    expect(resolver.resolve(req)).toBe('tenant-xyz');
  });
});

