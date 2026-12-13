# SentinelLite Knowledge Graph

**Purpose:** Fast architecture map for continuing development. Mermaid relationships are derived from the current workspace; details that are not yet linked in Prisma are explicitly marked.

## System Map

```mermaid
flowchart LR
  SOURCE[External Application] -->|Authorization: Bearer sk_live| APIKEY[API Key Guard]
  SIM[scripts/simulate-attack.mjs] -->|log payload| APIKEY

  APIKEY -->|applicationId| INGEST[EventsController POST /logs or /events]
  INGEST --> EVENTS[EventsService]
  EVENTS -->|create SecurityEvent| DB[(PostgreSQL / Prisma)]
  EVENTS --> DETECT[DetectionService]

  DETECT --> BUILTIN[Built-in Rules]
  DETECT --> DYNAMIC[Enabled DetectionRule rows]
  BUILTIN -->|create Alert| DB
  DYNAMIC -->|count matching events| DB
  DYNAMIC -->|create Alert| DB

  USER[Browser / SOC Analyst] -->|email + password| AUTH[AuthController]
  AUTH --> JWT[JWT Guard]
  JWT --> OVERVIEW[Overview]
  JWT --> EVENTUI[Events pages]
  JWT --> ALERTUI[Alerts pages]
  JWT --> INCIDENTUI[Incidents pages]
  JWT --> RULEUI[Rules page]
  JWT --> APPUI[Applications page]
  JWT --> AUDITUI[Audit page]

  OVERVIEW --> DB
  EVENTUI --> DB
  ALERTUI --> DB
  INCIDENTUI --> DB
  RULEUI --> DB
  APPUI --> DB
  AUDITUI --> DB

  DB --> WEB[Next.js Dashboard]
```

## Data Graph

```mermaid
erDiagram
  APPLICATION ||--o{ SECURITY_EVENT : produces
  SECURITY_EVENT ||--o{ ALERT : triggers
  INCIDENT ||--o{ ALERT : contains
  ALERT ||--o{ ALERT_COMMENT : has
  INCIDENT ||--o{ INCIDENT_COMMENT : has
  USER ||--o{ INCIDENT : assigned_to

  APPLICATION {
    string id PK
    string slug UK
    string apiKeyHash UK
    string keyPrefix
  }
  SECURITY_EVENT {
    string id PK
    string applicationId FK
    string eventType
    string severity
    datetime timestamp
  }
  ALERT {
    string id PK
    string severity
    string status
    string disposition
    string ruleId
    string eventId FK
    string incidentId FK
  }
  ALERT_COMMENT {
    string id PK
    string alertId FK
    string author
  }
  INCIDENT {
    string id PK
    string status
    string priority
    string assignedTo FK
  }
  INCIDENT_COMMENT {
    string id PK
    string incidentId FK
    string author
  }
  USER {
    string id PK
    string email UK
    string role
  }
  DETECTION_RULE {
    string id PK
    string eventType
    int threshold
    int windowSeconds
    boolean enabled
  }
  AUDIT_LOG {
    string id PK
    string actorEmail
    string action
    string targetType
    string targetId
  }
```

## Core Execution Flows

### Event ingestion and detection

1. `scripts/simulate-attack.mjs` or an external application calls `POST /api/v1/logs` or `/api/v1/events`.
2. `ApiKeyGuard` hashes the Bearer API key and resolves an active `Application`.
3. `EventsService.ingest()` normalizes the `IngestEventDto`, stores a `SecurityEvent`, and calls detection synchronously.
4. `DetectionService` runs registered built-in rules, then enabled database `DetectionRule` threshold rules.
5. Matching rules call `isDuplicate()` and create `Alert` records when deduplication permits.

Relevant files:

- `apps/api/src/auth/api-key.guard.ts`
- `apps/api/src/events/events.controller.ts`
- `apps/api/src/events/events.service.ts`
- `apps/api/src/detection/detection.service.ts`
- `apps/api/src/detection/rules/`
- `scripts/simulate-attack.mjs`

### Login and dashboard authorization

1. `POST /api/v1/auth/login` validates a `User` password and returns a JWT plus user role.
2. `apps/web/src/lib/api.ts` stores the JWT in `localStorage` and sends it as a Bearer token.
3. `JwtGuard` and `RolesGuard` protect dashboard reads and role-restricted mutations.

Relevant files:

- `apps/api/src/auth/auth.controller.ts`
- `apps/api/src/auth/auth.service.ts`
- `apps/api/src/auth/jwt.guard.ts`
- `apps/api/src/auth/roles.guard.ts`
- `apps/web/src/components/app-shell.tsx`
- `apps/web/src/lib/api.ts`

### Alert triage and incident response

1. Analysts list and inspect alerts through the Next.js alerts pages.
2. Alert status/disposition updates are audited by `AlertsService`.
3. The frontend creates an incident and connects selected alert IDs through `IncidentsService.create()`.
4. Incident status, priority, assignee, and comments are updated by incident endpoints and also audited where mutations exist.

Relevant files:

- `apps/api/src/alerts/alerts.service.ts`
- `apps/api/src/incidents/incidents.service.ts`
- `apps/web/src/app/alerts/[id]/page.tsx`
- `apps/web/src/app/incidents/page.tsx`

## Backend Modules

| Module | Primary responsibility | Database models |
|---|---|---|
| Auth | Login, current user, user assignment list, JWT/API-key and role guards | `User`, `AuditLog` |
| Applications | Register, disable/enable, rotate hashed API keys | `Application`, `AuditLog` |
| Events | Ingest, search, facet, and correlate events | `Application`, `SecurityEvent`, `Alert` |
| Detection | Built-in and database-threshold evaluation plus dedupe | `SecurityEvent`, `DetectionRule`, `Alert` |
| Rules | CRUD for dynamic threshold rules | `DetectionRule`, `AuditLog` |
| Alerts | List/detail, triage, comments | `Alert`, `AlertComment`, `SecurityEvent`, `Incident`, `AuditLog` |
| Incidents | Create/update incident, assignment, comments | `Incident`, `IncidentComment`, `Alert`, `User`, `AuditLog` |
| Overview | SOC totals and chart data | `SecurityEvent`, `Alert`, `Incident`, `Application` |
| Audit | Recent administrative/analyst activity | `AuditLog` |

## Frontend Routes

| Route | File | Main backend dependency |
|---|---|---|
| `/login` | `apps/web/src/app/login/page.tsx` | `POST /auth/login` |
| `/` | `apps/web/src/app/page.tsx` | `GET /overview`, `GET /auth/me` |
| `/events` | `apps/web/src/app/events/page.tsx` | `GET /events`, `GET /events/facets` |
| `/events/[id]` | `apps/web/src/app/events/[id]/page.tsx` | `GET /events/:id` |
| `/alerts` | `apps/web/src/app/alerts/page.tsx` | `GET /alerts` |
| `/alerts/[id]` | `apps/web/src/app/alerts/[id]/page.tsx` | alert detail/update/comment and incident creation |
| `/incidents` | `apps/web/src/app/incidents/page.tsx` | incidents CRUD, comments, and `/auth/users` |
| `/rules` | `apps/web/src/app/rules/page.tsx` | detection-rule CRUD |
| `/applications` | `apps/web/src/app/applications/page.tsx` | application registration/status/key rotation |
| `/audit` | `apps/web/src/app/audit/page.tsx` | `GET /audit-logs` |

## Runtime Topology

```mermaid
flowchart LR
  Browser[Next.js web :3000] -->|REST /api/v1| API[NestJS API :4000]
  Simulator[scripts/simulate-attack.mjs] -->|REST + API key| API
  API -->|Prisma| PG[(PostgreSQL :5432)]
```

Docker services are defined in `docker-compose.yml`. API startup is defined in `apps/api/Dockerfile`, and web startup/build configuration is in `apps/web/Dockerfile`.

## Known Graph Boundaries and Risks

- `DetectionRule` and `Alert.ruleId` are not foreign-key linked; dynamic rule IDs are stored with a `rule:` prefix and built-in rules use rule constants.
- `AuditLog.targetId` is an untyped string rather than a polymorphic Prisma relation.
- `Application` API keys are stored as SHA-256 digests; plaintext keys are only returned once at registration/rotation.
- Event ingestion is synchronous; detection failures are caught per rule but the ingestion write is not queue-backed or idempotent.
- The API key guard trusts the resolved application and ignores a submitted `dto.application` field rather than reconciling it.
- Alert promotion TODO remains in `AlertsService`; promotion is currently implemented through the frontend/incident service by connecting alerts to a new incident.
- API startup currently uses Prisma `db push` rather than a migration-first deployment workflow.
- Docker credentials and JWT secrets are development defaults and must be replaced for deployment.
- Alert-comment creation is not presently audited, unlike incident comments and major mutations.
- JWT storage in browser `localStorage` is a deployment hardening concern.

## Recommended Development Entry Points

- **Change ingestion or validation:** `apps/api/src/events/dto/ingest-event.dto.ts`, then `EventsService`.
- **Change a detection algorithm:** add or modify a registered rule under `apps/api/src/detection/rules/`.
- **Change dynamic thresholds:** `apps/api/src/rules/` and `DetectionService.evaluateDynamicRules()`.
- **Change triage workflow:** `apps/api/src/alerts/`, then the matching alert page/components.
- **Change incident workflow:** `apps/api/src/incidents/`, then `apps/web/src/app/incidents/page.tsx`.
- **Change dashboard metrics:** `apps/api/src/overview/overview.service.ts`, then `apps/web/src/app/page.tsx`.
- **Change SOC UI patterns:** reuse `apps/web/src/components/ui/*`, `PageHeader`, `SeverityBadge`, and `StatusBadge`.

## Repository Conventions

- Prefer existing Prisma models and services before introducing new abstractions.
- Prefer NestJS built-ins, standard TypeScript/JavaScript, and existing shadcn-style components.
- Add no speculative factories or dependencies.
- Use Docker for integration verification: API `4000`, web `3000`, PostgreSQL `5432`.
- Use the project UI constraints in `.context/anti-patterns.md` and `.context/visual-language.md`.
