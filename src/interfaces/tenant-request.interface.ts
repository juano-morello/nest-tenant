/**
 * Minimal HTTP request shape consumed by tenant resolvers.
 *
 * This decouples the library from Express / Fastify / any concrete
 * framework — resolvers only depend on the properties they actually read.
 *
 * Both Express `Request` and Fastify `FastifyRequest` satisfy this interface
 * without requiring explicit casts.
 */
export interface TenantRequest {
  /** Lowercased header map (Express-style). */
  headers: Record<string, string | string[] | undefined>;

  /** Hostname without port (e.g. `acme.app.com`). May be `undefined` on raw Node requests. */
  hostname?: string;

  /** Host header value, may include port (e.g. `acme.app.com:3000`). */
  host?: string;

  /** Request path (e.g. `/api/users`). */
  path?: string;

  /** Full request URL string. */
  url?: string;

  /** Parsed query-string parameters. */
  query?: Record<string, unknown>;
}

