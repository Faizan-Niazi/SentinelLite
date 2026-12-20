# SentinelLite — SIEM & Incident Response Platform
### Semester Project Documentation

---

## 1. Executive Summary
**SentinelLite** is a full-stack **Security Information and Event Management (SIEM)** and **Incident Response** platform built using **Next.js (TypeScript)**, **NestJS**, and **PostgreSQL (Prisma ORM)**. It is fully containerized with **Docker Compose** for consistent, one-command deployment.

External web applications send security events (such as failed logins, privilege escalations, or bulk data exports) to SentinelLite using per-application API keys. SentinelLite stores these events, evaluates them in real time against configurable detection rules, deduplicates alerts, and provides a Role-Based Access Control (RBAC) dashboard where security teams triage alerts, manage incidents, and maintain a complete audit trail.

---

## 2. Problem Statement & Objectives

### Problem Statement
Modern web applications generate continuous security events, but without centralized monitoring it is difficult to:
- Detect coordinated attacks (e.g., brute-force logins or privilege escalation) in real time.
- Prevent alert fatigue caused by duplicate alerts for the same attack source.
- Track who investigated, escalated, and resolved each security incident.
- Enforce strict separation of duties between administrators, analysts, and read-only auditors.

### Objectives
1. Provide a **secure log ingestion API** authenticated with per-application API keys (`sk_live_...`).
2. Implement an **automated rule engine** with threshold/time-window evaluation and **alert deduplication**.
3. Build an interactive **SOC Dashboard & Log Explorer** for real-time visibility and filtering.
4. Support full **Incident Response lifecycle** (`OPEN` → `INVESTIGATING` → `CONTAINED` → `RESOLVED` → `CLOSED`).
5. Enforce **JWT-based Authentication & RBAC** (`ADMIN`, `ANALYST`, `VIEWER`) on the backend.
6. Record all sensitive actions in an immutable **Audit Log**.

---

## 3. System Architecture

```mermaid
flowchart LR
    App["External Apps /<br/>simulate-attack.mjs"] -->|"POST /api/v1/logs<br/>(API Key: sk_live_...)"| API["NestJS API<br/>(Port 4000)"]
    User["SOC Team<br/>(ADMIN / ANALYST / VIEWER)"] -->|"HTTPS / JWT"| Web["Next.js Dashboard<br/>(Port 3000)"]
    Web -->|"REST API (/api/v1)"| API
    API -->|"Prisma ORM"| DB[("PostgreSQL<br/>(Port 5432)")]
    API -->|"Rule Engine<br/>& Deduplication"| DB
```

### Containerized Services (`docker-compose.yml`)
| Service | Container | Port | Purpose |
|---|---|---|---|
| `web` | `sentinellite-web` | `3000` | Next.js TypeScript SOC Dashboard |
| `api` | `sentinellite-api` | `4000` | NestJS REST API (`/api/v1`), Auth, Rule Engine |
| `postgres` | `sentinellite-postgres` | `5432` | PostgreSQL 16 database (healthchecked) |

---

## 4. Technology Stack
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, TanStack React Query
- **Backend:** NestJS, TypeScript, Passport/JWT, `class-validator`
- **Database & ORM:** PostgreSQL 16, Prisma ORM (`prisma db push` on container startup)
- **DevOps / Runtime:** Docker & Docker Compose
- **Testing / Simulation:** `scripts/simulate-attack.mjs` (live attack log generator)

---

## 5. Key Features & Modules
1. **Authentication & RBAC:** JWT-based login with `JwtGuard` and `RolesGuard` enforcing `ADMIN`, `ANALYST`, and `VIEWER` permissions.
2. **Application & API Key Management:** Register monitored applications and manage their `sk_live_...` API keys used for log ingestion.
3. **Log Ingestion API:** Accepts security events via `POST /api/v1/logs` and `POST /api/v1/events`, validated by `ApiKeyGuard`.
4. **Log Explorer:** Filter and search ingested logs by event type, application, severity, email, or IP address.
5. **Detection Rules Management:** Configure threshold-based rules (event type, threshold count, time window, severity) and enable/disable or delete rules.
6. **Rule Engine & Deduplication:** Automatically evaluates incoming events against active rules and prevents duplicate open alerts for the same rule + IP combination.
7. **Alert Management:** View, filter, acknowledge, resolve, comment on, and escalate alerts to incidents.
8. **Incident Management:** Create incidents, assign analysts, post investigation notes, and transition statuses (`OPEN` → `INVESTIGATING` → `CONTAINED` → `RESOLVED` → `CLOSED`).
9. **Audit Log:** Tracks administrative and analyst actions for accountability and compliance.
10. **SOC Overview Dashboard:** Displays 24-hour event volume trends, severity breakdown, top source IPs, open incidents count, and recent alerts.

---

## 6. Role-Based Access Control (RBAC) Matrix

All protected endpoints require a valid JWT (`JwtGuard`). Write operations are strictly restricted via `@Roles(...)` and `RolesGuard` (unauthorized actions return `403 Forbidden`).

| Action / Module | ADMIN | ANALYST | VIEWER |
|---|:---:|:---:|:---:|
| View Dashboard, Logs, Alerts, Incidents, Rules, Audit Log | ✅ | ✅ | ✅ |
| Manage Applications & API Keys (create / update / delete) | ✅ | ❌ | ❌ |
| Manage Detection Rules (create / update / delete) | ✅ | ❌ | ❌ |
| Manage Alerts (triage, status change, comment, escalate) | ✅ | ✅ | ❌ |
| Manage Incidents (create, assign, status update, notes) | ✅ | ✅ | ❌ |

---

## 7. End-to-End Working Flow
1. **Event Generation:** An external web application (or `scripts/simulate-attack.mjs` during demos) emits a security event (e.g., failed login).
2. **Authenticated Ingestion:** The event is sent via HTTP `POST /api/v1/logs` with the application's API key (`sk_live_...`). `ApiKeyGuard` verifies the key and persists the log in PostgreSQL.
3. **Real-Time Detection:** The Rule Engine checks active rules matching the `eventType`. If the threshold is exceeded within the configured time window, an **Alert** is generated (skipping creation if an open alert already exists for the same rule and IP).
4. **Triage & Escalation:** An `ADMIN` or `ANALYST` reviews the alert in the **Alerts** view, adds investigation comments, and escalates serious threats into an **Incident**.
5. **Incident Response:** Analysts update the incident lifecycle (`OPEN` → `INVESTIGATING` → `CONTAINED` → `RESOLVED` → `CLOSED`) and log investigation notes.
6. **Auditability:** All key actions are automatically recorded in the **Audit Log** for review by admins and read-only viewers.

---

## 8. Setup, Running & Live Demo

### Prerequisites
- Docker & Docker Compose

### Start the Platform
```bash
docker compose up --build -d
```
- **Web Dashboard:** `http://localhost:3000`
- **API Base URL:** `http://localhost:4000/api/v1`

### Default Seeded Accounts
Password for all demo accounts: `Sentinel@123` (or `SEED_ADMIN_PASSWORD` if overridden).

| Role | Email |
|---|---|
| `ADMIN` | `admin@sentinellite.local` |
| `ANALYST` | `analyst@sentinellite.local` |
| `VIEWER` | `viewer@sentinellite.local` |

### View Initial API Keys
```bash
docker compose logs api
```

### Run Live Attack Simulation
Using a valid `sk_live_...` API key from the **Applications** page or container logs:
```bash
SIEM_API_KEY=sk_live_your_key_here node scripts/simulate-attack.mjs
```
The simulator generates realistic brute-force login attempts, privilege escalation events, and bulk data exports.

---

## 9. Deployment Guidelines
For production deployment on a VPS/Cloud VM (e.g., AWS EC2, DigitalOcean):
1. Configure strong environment variables (`SEED_ADMIN_PASSWORD`, JWT secret, PostgreSQL credentials).
2. Run `docker compose up --build -d`.
3. Place a reverse proxy (**Nginx** or **Caddy**) in front of ports `3000` and `4000` with HTTPS/TLS enabled.
4. Restrict firewall rules so only ports `80/443` are publicly accessible (do **not** expose PostgreSQL port `5432`).

---

## 10. Future Enhancements
- Email/Slack/Webhook notifications for `CRITICAL` alerts.
- Automated IP blocking / SOAR playbooks.
- Long-term log retention policies and CSV/PDF incident report export.
- Multi-factor authentication (MFA) for dashboard accounts.

---

## 11. Conclusion
SentinelLite demonstrates a complete, production-style SIEM and incident response workflow in a clean, containerized architecture. It integrates authenticated log ingestion, automated threshold-based threat detection with deduplication, full incident lifecycle tracking, strict RBAC, and audit logging.
