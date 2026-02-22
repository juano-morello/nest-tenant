import * as jwt from 'jsonwebtoken';
import { JwtResolver } from '../../../src/resolvers/jwt.resolver';
import { DEFAULT_CLAIM_KEY } from '../../../src/constants';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mockRequest(headers: Record<string, any> = {}): Request {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { headers } as any;
}

function createToken(payload: object, secret?: string): string {
  return jwt.sign(payload, secret ?? 'test-secret');
}

describe('JwtResolver', () => {
  it('should extract tenant ID from the default claim (decode mode)', () => {
    const resolver = new JwtResolver({ type: 'jwt' });
    const token = createToken({ [DEFAULT_CLAIM_KEY]: 'tenant-abc' });
    const req = mockRequest({ authorization: `Bearer ${token}` });
    expect(resolver.resolve(req)).toBe('tenant-abc');
  });

  it('should extract tenant ID with jwtSecret (verify mode)', () => {
    const secret = 'my-secret';
    const resolver = new JwtResolver({ type: 'jwt', jwtSecret: secret });
    const token = createToken({ tenantId: 'tenant-xyz' }, secret);
    const req = mockRequest({ authorization: `Bearer ${token}` });
    expect(resolver.resolve(req)).toBe('tenant-xyz');
  });

  it('should return null for invalid token when jwtSecret is provided', () => {
    const resolver = new JwtResolver({ type: 'jwt', jwtSecret: 'correct-secret' });
    const token = createToken({ tenantId: 'tenant-xyz' }, 'wrong-secret');
    const req = mockRequest({ authorization: `Bearer ${token}` });
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should extract tenant ID from a custom claim key', () => {
    const resolver = new JwtResolver({ type: 'jwt', claimKey: 'orgId' });
    const token = createToken({ orgId: 'org-42' });
    const req = mockRequest({ authorization: `Bearer ${token}` });
    expect(resolver.resolve(req)).toBe('org-42');
  });

  it('should support nested claim paths (dot notation)', () => {
    const resolver = new JwtResolver({ type: 'jwt', claimKey: 'organization.tenantId' });
    const token = createToken({ organization: { tenantId: 'nested-tenant' } });
    const req = mockRequest({ authorization: `Bearer ${token}` });
    expect(resolver.resolve(req)).toBe('nested-tenant');
  });

  it('should return null when Authorization header is missing', () => {
    const resolver = new JwtResolver({ type: 'jwt' });
    const req = mockRequest({});
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null when Authorization header is not Bearer scheme', () => {
    const resolver = new JwtResolver({ type: 'jwt' });
    const req = mockRequest({ authorization: 'Basic dXNlcjpwYXNz' });
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null when claim value is not a string', () => {
    const resolver = new JwtResolver({ type: 'jwt' });
    const token = createToken({ tenantId: 12345 });
    const req = mockRequest({ authorization: `Bearer ${token}` });
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null when claim path does not exist', () => {
    const resolver = new JwtResolver({ type: 'jwt', claimKey: 'nonexistent.path' });
    const token = createToken({ tenantId: 'abc' });
    const req = mockRequest({ authorization: `Bearer ${token}` });
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should return null for malformed token', () => {
    const resolver = new JwtResolver({ type: 'jwt' });
    const req = mockRequest({ authorization: 'Bearer not-a-valid-jwt' });
    expect(resolver.resolve(req)).toBeNull();
  });

  it('should verify token with Buffer secret (no cast needed)', () => {
    const secretStr = 'buffer-secret';
    const bufferSecret = Buffer.from(secretStr);
    const resolver = new JwtResolver({ type: 'jwt', jwtSecret: bufferSecret });
    const token = jwt.sign({ tenantId: 'buf-tenant' }, bufferSecret);
    const req = mockRequest({ authorization: `Bearer ${token}` });
    expect(resolver.resolve(req)).toBe('buf-tenant');
  });
});

