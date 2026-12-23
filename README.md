# SentinelLite — SIEM & Incident Response Platform

**SentinelLite** is a full-stack Security Information and Event Management (SIEM) and incident response platform built with **Next.js (TypeScript)**, **NestJS**, and **PostgreSQL (Prisma)** — packaged to run completely in Docker.

*(Adapted and simplified from [Miraku17/siem](https://github.com/Miraku17/siem) for semester project submission.)*

---

## Screenshots

### SOC War-Room Overview
![SentinelLite SOC War-Room Overview](docs/screenshots/dashboard-overview.png)

### Sentinel AI Command & SOAR (Reversible PII Tokenization)
![SentinelLite Sentinel AI Command](docs/screenshots/sentinel-ai.png)

### Split-Pane Event Explorer & Forensic Inspector
![SentinelLite Event Explorer](docs/screenshots/event-explorer.png)

### 5-Column Incident Response Kanban Board
![SentinelLite Incidents Kanban](docs/screenshots/incidents-kanban.png)

> All page screenshots (Login, Light Mode, Alerts Workbench, Detection Rules, Applications Pipeline, Audit Trail, Security & MFA Vault, Team & Access IAM) are available in [`docs/screenshots/`](docs/screenshots/).

---

## Features
1. **Authentication & RBAC:** JWT login with `ADMIN`, `ANALYST`, and `VIEWER` roles enforced by NestJS guards.
2. **Log Ingestion API:** `POST /api/v1/logs` (and `/api/v1/events`) authenticated via per-application API keys (`x-api-key`).
3. **Log Explorer:** Search and filter security events by event type, application, severity, email, or IP address.
4. **Detection Rules Management:** Admins create, enable/disable, or delete threshold rules (event type, threshold, time window, severity).
5. **Rule Engine & Deduplication:** Evaluates incoming logs against built-in and dynamic rules, preventing duplicate open alerts per rule + IP.
6. **Alert Management:** View alerts, triage disposition, acknowledge/resolve, add comments, or escalate to an incident.
7. **Incident Management & Notes:** Create incidents, assign analysts, update status (`OPEN`, `INVESTIGATING`, `CONTAINED`, `RESOLVED`, `CLOSED`), and post investigation comments.
8. **Audit Log:** Records administrative and analyst actions.
9. **SOC Dashboard:** 24h event volume chart, severity breakdown, top source IPs, open incidents count, and recent alerts.
10. **Fake Log Generator:** `scripts/simulate-attack.mjs` simulates brute-force login, privilege escalation, and bulk export events for live demos.

---

## Quick Start (Docker)

```bash
docker compose up --build -d
```

- **Web Dashboard:** http://localhost:3000
- **API Base URL:** http://localhost:4000/api/v1

### Default Seeded Accounts
Password for all demo accounts: `Sentinel@123` (or `SEED_ADMIN_PASSWORD` if overridden).

| Role | Email |
|---|---|
| `ADMIN` | `admin@sentinellite.local` |
| `ANALYST` | `analyst@sentinellite.local` |
| `VIEWER` | `viewer@sentinellite.local` |

To view the generated API keys for `Demo Web App` and `Auth Gateway` on first seed:
```bash
docker compose logs api
```

---

## Live Attack Simulation (Demo)

Copy an API key from `docker compose logs api` (or register a new application in the **Applications** page), then run:

```bash
SIEM_API_KEY=sk_live_your_key_here node scripts/simulate-attack.mjs
```
