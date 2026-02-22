import { TenantResolver } from '../interfaces/tenant-resolver.interface';
import { TenantRequest } from '../interfaces/tenant-request.interface';
import { JwtResolverConfig } from '../interfaces/tenant-module-options.interface';
import { DEFAULT_CLAIM_KEY } from '../constants';

/**
 * Extracts the tenant ID from a JWT Bearer token claim.
 *
 * - If `jwtSecret` is provided, verifies the token using `jsonwebtoken.verify()`.
 * - If `jwtSecret` is omitted, decodes without verification using `jsonwebtoken.decode()`.
 * - Gracefully handles missing `jsonwebtoken` package (returns null).
 */
export class JwtResolver implements TenantResolver {
  private readonly claimKey: string;
  private readonly jwtSecret?: string | Buffer;
  private jwt: typeof import('jsonwebtoken') | null = null;
  private jwtLoadAttempted = false;

  constructor(config: JwtResolverConfig) {
    this.claimKey = config.claimKey ?? DEFAULT_CLAIM_KEY;
    this.jwtSecret = config.jwtSecret;
  }

  resolve(request: TenantRequest): string | null {
    const headers = request.headers;
    if (!headers) return null;

    const authHeader = headers['authorization'] ?? headers['Authorization'];
    if (typeof authHeader !== 'string') return null;

    if (!authHeader.startsWith('Bearer ')) return null;

    const token = authHeader.slice(7).trim();
    if (!token) return null;

    const jwt = this.loadJsonwebtoken();
    if (!jwt) return null;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let payload: any;

    try {
      if (this.jwtSecret) {
        payload = jwt.verify(token, this.jwtSecret!);
      } else {
        payload = jwt.decode(token);
      }
    } catch {
      return null;
    }

    if (!payload || typeof payload !== 'object') return null;

    const value = this.getNestedValue(payload, this.claimKey);

    if (typeof value !== 'string') return null;

    return value;
  }

  private loadJsonwebtoken(): typeof import('jsonwebtoken') | null {
    if (this.jwtLoadAttempted) return this.jwt;
    this.jwtLoadAttempted = true;

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      this.jwt = require('jsonwebtoken');
    } catch {
      this.jwt = null;
    }

    return this.jwt;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private getNestedValue(obj: any, path: string): unknown {
    const parts = path.split('.');
    let current = obj;

    for (const part of parts) {
      if (current == null || typeof current !== 'object') return undefined;
      current = current[part];
    }

    return current;
  }
}

