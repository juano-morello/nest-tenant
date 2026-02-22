import { isIP } from 'net';
import { TenantResolver } from '../interfaces/tenant-resolver.interface';
import { SubdomainResolverConfig } from '../interfaces/tenant-module-options.interface';
import { DEFAULT_SUBDOMAIN_POSITION } from '../constants';

/**
 * Extracts the tenant ID from the request hostname's subdomain.
 *
 * Given `acme.app.com`, the subdomains (from left) are: `['acme']`.
 * The `position` config selects which subdomain segment to use (default: 0 = leftmost).
 *
 * Returns `null` for:
 * - Bare domains with no subdomain (e.g., `app.com`)
 * - `localhost`
 * - IP addresses
 */
export class SubdomainResolver implements TenantResolver {
  private readonly position: number;

  constructor(config: SubdomainResolverConfig) {
    this.position = config.position ?? DEFAULT_SUBDOMAIN_POSITION;
  }

  resolve(request: Request): string | null {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const req = request as any;

    // Use hostname (no port) if available, otherwise parse host header
    let hostname: string = req.hostname ?? req.host ?? '';

    // Strip port if present (e.g., from host header)
    if (hostname.includes(':')) {
      hostname = hostname.split(':')[0];
    }

    if (!hostname) return null;

    // Return null for localhost
    if (hostname === 'localhost') return null;

    // Return null for IP addresses (IPv4 and IPv6)
    if (isIP(hostname) !== 0) return null;

    const parts = hostname.split('.');

    // A bare domain like "app.com" has 2 parts — no subdomains
    // A domain like "acme.app.com" has 3 parts — 1 subdomain
    // Subdomains are everything except the last 2 parts (TLD + domain)
    if (parts.length <= 2) return null;

    const subdomains = parts.slice(0, parts.length - 2);

    if (this.position >= subdomains.length) return null;

    return subdomains[this.position];
  }
}

