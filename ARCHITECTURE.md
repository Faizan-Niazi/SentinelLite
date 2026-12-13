# SentinelLite Dependency Tree (Page → API → Database)

| Page / Route | Frontend File | Backend Endpoint(s) | Prisma Model(s) |
|---|---|---|---|
| `/login` | `apps/web/src/app/login/page.tsx` | `POST /api/v1/auth/login` | `User`, `AuditLog` |
| `/` (Overview) | `apps/web/src/app/page.tsx` | `GET /api/v1/overview`, `GET /api/v1/auth/me` | `SecurityEvent`, `Alert`, `Incident`, `Application`, `User` |
| `/events` | `apps/web/src/app/events/page.tsx` | `GET /api/v1/events`, `GET /api/v1/events/facets` | `SecurityEvent`, `Application` |
| `/events/[id]` | `apps/web/src/app/events/[id]/page.tsx` | `GET /api/v1/events/:id` | `SecurityEvent`, `Alert`, `Incident` |
| `/alerts` | `apps/web/src/app/alerts/page.tsx` | `GET /api/v1/alerts` | `Alert` |
| `/alerts/[id]` | `apps/web/src/app/alerts/[id]/page.tsx` | `GET /api/v1/alerts/:id`, `PATCH /api/v1/alerts/:id`, `POST /api/v1/alerts/:id/comments`, `POST /api/v1/incidents` | `Alert`, `AlertComment`, `SecurityEvent`, `Incident`, `AuditLog` |
| `/incidents` | `apps/web/src/app/incidents/page.tsx` | `GET /api/v1/incidents`, `POST /api/v1/incidents`, `GET /api/v1/incidents/:id`, `PATCH /api/v1/incidents/:id`, `POST /api/v1/incidents/:id/comments`, `GET /api/v1/auth/users` | `Incident`, `IncidentComment`, `Alert`, `User`, `AuditLog` |
| `/rules` | `apps/web/src/app/rules/page.tsx` | `GET /api/v1/rules`, `POST /api/v1/rules`, `PATCH /api/v1/rules/:id`, `DELETE /api/v1/rules/:id` | `DetectionRule`, `AuditLog` |
| `/applications` | `apps/web/src/app/applications/page.tsx` | `GET /api/v1/applications`, `POST /api/v1/applications`, `PATCH /api/v1/applications/:id/status`, `POST /api/v1/applications/:id/rotate` | `Application`, `AuditLog` |
| `/audit` | `apps/web/src/app/audit/page.tsx` | `GET /api/v1/audit-logs` | `AuditLog` |
| Log Ingestion | `scripts/simulate-attack.mjs` | `POST /api/v1/logs` (or `/api/v1/events`) | `Application`, `SecurityEvent`, `DetectionRule`, `Alert` |
