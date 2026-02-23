# Architecture Overview

This page describes the internal architecture of `@juanomorello/nest-tenant` and how its components interact during a request.

## Request Flow

The following diagram shows how an HTTP request flows through the library's middleware, guard, and context layers:

```mermaid
sequenceDiagram
    participant Client
    participant Middleware as TenantContextMiddleware
    participant Store as TenantStore (ALS)
    participant Guard as TenantGuard
    participant Controller
    participant Context as TenantContext
    participant Pool as TenantAwarePool
    participant PG as PostgreSQL

    Client->>Middleware: HTTP Request
    Middleware->>Middleware: Resolve tenant ID (via Resolver)
    Middleware->>Store: store.run({ tenantId })
    Store-->>Middleware: AsyncLocalStorage context set
    Middleware->>Guard: Next (guard check)

    alt @PublicRoute() or excludePaths match
        Guard-->>Controller: Allow (skip tenant check)
    else hasTenant() = true
        Guard-->>Controller: Allow
    else onMissingTenant = 'throw'
        Guard-->>Client: 403 TenantNotFoundError
    else onMissingTenant = 'skip'
        Guard-->>Controller: Allow (no tenant)
    end

    Controller->>Context: withConnection(callback)
    Context->>Pool: pool.connect()
    Pool->>PG: BEGIN
    Pool->>PG: SELECT set_config('app.current_tenant', tenantId, true)
    PG-->>Pool: Session variable set
    Pool-->>Context: TenantScopedConnection
    Context->>Controller: callback(connection)
    Controller->>PG: SELECT * FROM orders (RLS filters by tenant)
    PG-->>Controller: Filtered rows
    Controller->>Context: callback returns
    Context->>PG: COMMIT
    Context->>Pool: release()
    Controller-->>Client: JSON Response
```

## Module Dependency Graph

The `TenantModule.forRoot()` method registers several internal providers. This diagram shows the dependency relationships:

```mermaid
graph TD
    TM[TenantModule] --> RF[ResolverFactory]
    TM --> TS[TenantStore]
    TM --> SM[SessionManager]
    TM --> CT[ConnectionTracker]
    TM --> TAP[TenantAwarePool]
    TM --> BS[BypassService]
    TM --> TC[TenantContext]
    TM --> BI[BypassRLSInterceptor]
    TM --> TG[TenantGuard]
    TM --> TCM[TenantContextMiddleware]

    RF --> HR[HeaderResolver]
    RF --> JR[JwtResolver]
    RF --> SR[SubdomainResolver]
    RF --> CR[CustomResolver]

    SM --> TS
    SM --> SIS[TenantIsolationStrategy]
    TAP --> SM
    TAP --> CT
    TAP --> Pool[pg.Pool]
    BS --> Pool
    TC --> TS
    TC --> TAP
    TC --> BS
    BI --> TC
    TG --> TS

    TCM --> RF
    TCM --> TS
    TCM --> EE[EventEmitter]

    style TM fill:#4CAF50,color:#fff
    style TC fill:#2196F3,color:#fff
    style TG fill:#FF9800,color:#fff
    style TAP fill:#9C27B0,color:#fff
```

### Key Components

| Component | Responsibility |
|-----------|---------------|
| **TenantStore** | `AsyncLocalStorage`-based store for the current tenant ID |
| **ResolverFactory** | Creates the appropriate resolver based on config |
| **SessionManager** | Executes `SET LOCAL` / `SET search_path` via the configured strategy |
| **ConnectionTracker** | Tracks active connections for graceful shutdown |
| **TenantAwarePool** | Pool wrapper that applies isolation before returning connections |
| **BypassService** | Manages connections that bypass RLS |
| **TenantContext** | Public facade — the only injectable consumers use |
| **BypassRLSInterceptor** | Global interceptor that reads `@BypassRLS()` metadata |
| **TenantGuard** | Global guard enforcing tenant requirements |
| **TenantContextMiddleware** | Resolves tenant ID and stores it in ALS |

## Strategy Pattern

The library uses a strategy pattern for tenant isolation, allowing different approaches:

```mermaid
classDiagram
    class TenantIsolationStrategy {
        <<interface>>
        +name: string
        +applyIsolation(client: PoolClient, tenantId: string): Promise~void~
    }

    class RlsStrategy {
        +name = "rls"
        -sessionManager: SessionManager
        +applyIsolation(client, tenantId)
    }

    class SchemaStrategy {
        +name = "schema"
        -options: SchemaStrategyOptions
        +applyIsolation(client, tenantId)
    }

    class HybridStrategy {
        +name = "hybrid"
        -strategies: TenantIsolationStrategy[]
        +applyIsolation(client, tenantId)
    }

    TenantIsolationStrategy <|.. RlsStrategy
    TenantIsolationStrategy <|.. SchemaStrategy
    TenantIsolationStrategy <|.. HybridStrategy
    HybridStrategy o-- TenantIsolationStrategy : composes 1..*
```

| Strategy | SQL Executed |
|----------|-------------|
| **RlsStrategy** | `SELECT set_config('app.current_tenant', $1, true)` |
| **SchemaStrategy** | `SET search_path = "tenant_<id>", "public"` |
| **HybridStrategy** | Runs all composed strategies in sequence |

## Connection Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Idle: Pool created
    Idle --> Acquired: pool.connect()
    Acquired --> Isolated: BEGIN + SET LOCAL
    Isolated --> InUse: callback(connection)
    InUse --> Committed: COMMIT
    InUse --> RolledBack: ROLLBACK (on error)
    Committed --> Released: connection.release()
    RolledBack --> Released: connection.release()
    Released --> Idle: Returned to pool
    Released --> [*]: Pool shutdown (drain)
```

The `withConnection()` method manages this entire lifecycle automatically. Manual connection management via `getConnection()` requires the caller to handle `release()` and error cases.

