import { SubdomainResolver } from '../../../src/resolvers/subdomain.resolver';
import { TenantRequest } from '../../../src/interfaces/tenant-request.interface';

function mockRequest(hostname: string, host?: string): TenantRequest {
  const req: TenantRequest = { headers: { host: host ?? hostname } };
  if (hostname !== undefined) req.hostname = hostname;
  if (host !== undefined) req.host = host;
  return req;
}

describe('SubdomainResolver', () => {
  it('should extract the leftmost subdomain by default', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('acme.app.com');
    expect(resolver.resolve(req)).toBe('acme');
  });

  it('should extract subdomain at the specified position', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain', position: 1 });
    const req = mockRequest('us.acme.app.com');
    expect(resolver.resolve(req)).toBe('acme');
  });

  it('should return null for bare domain (no subdomain)', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('app.com');
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null for localhost', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('localhost');
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null for IPv4 addresses', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('192.168.1.1');
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null for IPv6 loopback address (::1)', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('::1');
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null for IPv6 full address', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('2001:0db8:85a3:0000:0000:8a2e:0370:7334');
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null when position is out of range', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain', position: 5 });
    const req = mockRequest('acme.app.com');
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should strip port from hostname', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('acme.app.com:3000');
    expect(resolver.resolve(req)).toBe('acme');
  });

  it('should return null when hostname is empty', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('');
    expect(resolver.resolve(req)).toBeNull();
  });
});

