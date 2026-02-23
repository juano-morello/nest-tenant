---
layout: home

hero:
  name: '@juanomorello/nest-tenant'
  text: Multi-Tenant Isolation for NestJS
  tagline: PostgreSQL Row-Level Security made simple — isolate tenant data at the database level with zero application-layer filtering.
  actions:
    - theme: brand
      text: Get Started
      link: /getting-started/installation
    - theme: alt
      text: View on GitHub
      link: https://github.com/juanomorello/nest-tenant

features:
  - icon: 🔒
    title: Row-Level Security
    details: Tenant data is enforced at the PostgreSQL level via SET LOCAL set_config(). No application-layer filtering needed.
  - icon: 🔑
    title: Multiple Resolvers
    details: Extract tenant ID from HTTP headers, JWT claims, subdomains, or a custom function/class with full DI support.
  - icon: 🧵
    title: AsyncLocalStorage Context
    details: Tenant context propagated automatically across the entire request lifecycle — no manual passing required.
  - icon: 🛡️
    title: Configurable Guard
    details: Global TenantGuard with @PublicRoute() exclusions, path patterns, RegExp support, and configurable behavior.
  - icon: 🔄
    title: ORM Adapters
    details: First-class support for TypeORM, Prisma, and Drizzle via dedicated adapter modules with withClient() API.
  - icon: 📊
    title: Event System
    details: Subscribe to tenant.resolved, tenant.bypass, tenant.error, and tenant.session.set events via @nestjs/event-emitter.
  - icon: 🏗️
    title: Multi-Strategy
    details: Choose RLS, Schema-per-Tenant, or Hybrid isolation. Implement TenantIsolationStrategy for custom strategies.
  - icon: ⚡
    title: SAVEPOINT Transactions
    details: Nested withTransaction() calls use real PostgreSQL SAVEPOINTs — no silent data loss from flattened transactions.
---

