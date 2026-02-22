import { TenantResolver } from '../interfaces/tenant-resolver.interface';
import { TenantRequest } from '../interfaces/tenant-request.interface';
import { HeaderResolverConfig } from '../interfaces/tenant-module-options.interface';
import { DEFAULT_HEADER_NAME } from '../constants';

/**
 * Extracts the tenant ID from an HTTP request header.
 * Header name comparison is case-insensitive (Express lowercases all headers).
 */
export class HeaderResolver implements TenantResolver {
  private readonly headerName: string;

  constructor(config: HeaderResolverConfig) {
    this.headerName = (config.headerName ?? DEFAULT_HEADER_NAME).toLowerCase();
  }

  resolve(request: TenantRequest): string | null {
    const headers = request.headers;
    if (!headers) return null;

    const value = headers[this.headerName];

    // If Express passes an array (duplicate headers), return null
    if (Array.isArray(value)) return null;

    if (typeof value !== 'string') return null;

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}

