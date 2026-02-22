import { SubdomainResolver } from '../../../src/resolvers/subdomain.resolver';

function mockRequest(hostname: string, host?: string): Request {
  const req: any = {};
  if (hostname !== undefined) req.hostname = hostname;
  if (host !== undefined) req.host = host;
  req.headers = { host: host ?? hostname };
  return req as Request;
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

  it('should return null for IP addresses', () => {
    const resolver = new SubdomainResolver({ type: 'subdomain' });
    const req = mockRequest('192.168.1.1');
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

