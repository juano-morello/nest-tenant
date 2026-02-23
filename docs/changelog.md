# Changelog

All notable changes to `@juanomorello/nest-tenant` will be documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] — 2026-02-22

### Added

- **TenantModule** with `forRoot()` and `forRootAsync()` configuration
- **Resolver types**: Header, JWT, Subdomain, Custom (function and class-based)
- **TenantContext** injectable service with `withConnection()`, `withTransaction()`, and `withBypassConnection()`
- **TenantGuard** global guard with `excludePaths`, `@PublicRoute()`, and configurable `onMissingTenant` behavior
- **Bypass RLS** support via `@BypassRLS()` decorator with audit events
- **Lifecycle events**: `tenant.resolved`, `tenant.bypass`, `tenant.error`, `tenant.session.set`
- **Error classes**: `TenantNotFoundError`, `TenantForbiddenError`, `TenantSessionError`
- **Multi-strategy isolation**: RLS (default), Schema-per-Tenant, Hybrid, Custom
- **ORM Adapters**: TypeORM, Prisma, Drizzle — each with `withClient()` API
- **PolicyBuilder** fluent DSL for generating PostgreSQL RLS policies
- **CLI**: `nest-tenant init`, `nest-tenant migration:create`, `nest-tenant policy:generate`
- **Savepoint support** for nested `withTransaction()` calls
- **Connection tracking** with graceful shutdown drain
- **Tenant ID validation** via custom validator function

