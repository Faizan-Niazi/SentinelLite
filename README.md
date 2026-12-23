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

### Sentinel AI & Autonomous SOAR (`/ai`)
- **Zero-Trust Reversible Pseudonymization:** Strips secrets/JWTs/`sk_live_` keys (`[REDACTED_SECRET]`) and swaps emails & IPs for per-request tokens (`ACTOR_01`, `EXT_IP_01`, `INT_IP_01`) before calling Gemini, then re-hydrates real values on return so the LLM sees exact attack patterns with zero raw PII leakage.
- **Hybrid Privacy Modes:** `TOKENIZED_CLOUD` (Gemini with AES-256-GCM encrypted API key vault) and `LOCAL_ONLY` heuristic fallback for air-gapped/offline demos.
- **3 Autonomy Modes:** `COPILOT` (suggest only), `SEMI_AUTO`, and `AUTONOMOUS` (auto-blocks high-confidence external attacker IPs with TTL expiry and private/caller IP safety guardrails).
- **Natural-Language Detection Rule Builder:** Converts plain-English threat descriptions into deployable threshold rules.
- **Enforced SOAR Blocklist:** Active blocked IPs are rejected directly at `POST /api/v1/logs` with `403 Forbidden`.

### Authentication, TOTP MFA & IAM Hardening (`/login`, `/security`, `/users`)
- **Strict RBAC:** JWT login with `ADMIN`, `ANALYST`, and `VIEWER` roles enforced by NestJS `JwtGuard` + `RolesGuard` (`403` on unauthorized writes).
- **RFC 6238 TOTP MFA:** Pure-TypeScript SVG QR enrollment, AES-256-GCM encrypted secrets, 8 single-use hashed backup recovery codes, and 2-step login verification (`mfa_challenge` tokens rejected on API routes).
- **Session & Brute-Force Protection:** Per-device `jti` session tracking & instant revocation, sliding-window IP rate limiting (`429`), 5-strike account lockout (`423`), strong password policy, and HTTP security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`).
- **Admin IAM Directory (`/users`):** Provision operators, switch roles, unlock locked accounts, reset MFA, and activate/deactivate users (with self-lockout protection).

### Tactical SOC Operations Console
- **War-Room Overview (`/`):** SVG Command Readiness gauge, MITRE ATT&CK kill-chain matrix, 24h telemetry stream, event classification donut, hostile source IP radar, and live detection triage stream.
- **Split-Pane Workbenches (`/events`, `/alerts`):** 24-bar stream activity strip, independently scrolling forensic inspector, raw JSON copy, IP pivoting, segmented alert pipeline ribbon, and rapid triage panel.
- **5-Column Incident Kanban (`/incidents`):** `OPEN` → `INVESTIGATING` → `CONTAINED` → `RESOLVED` → `CLOSED` board with 1-click stage advancement, Table switcher, linked alerts, and analyst notes.
- **Detection Rules Studio (`/rules`):** 4 core correlation signatures (`auth.brute_force`, `auth.brute_force_success`, `authz.privilege_escalation`, `data.mass_export`) + dynamic sliding-window threshold rules with deduplication and quick presets.
- **Applications & Ingestion (`/applications`):** Per-app `sk_live_` API keys (SHA-256 hashed at rest), key rotation, and tabbed `cURL` / `Node.js` / `Python` SDK snippets.
- **Forensic Audit Trail (`/audit`):** Immutable log of auth, MFA, alert, incident, rule, IAM, and AI/SOAR actions with category filter chips and full detail drawer.
- **Command Cockpit UI:** Local offline-safe `Space Grotesk` + `Plus Jakarta Sans` + `Fira Code` fonts, dark-first obsidian/cyan theme with Light toggle, collapsible sidebar dock, `Ctrl+K` command palette, and live `10s / 30s` polling.
- **Attack Simulator:** `scripts/simulate-attack.mjs` simulates built-in attacks, catalog events, and dynamic rules for live demos.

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
