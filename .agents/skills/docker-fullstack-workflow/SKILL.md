---
name: docker-fullstack-workflow
description: >-
  Docker-first build, verification, and attack-simulation workflow for SentinelLite
  (Next.js + TypeScript + NestJS + PostgreSQL).
---

# SentinelLite Docker Full-Stack Workflow

## 1. Service & Port Map
- `postgres`: `5432` (healthchecked via `pg_isready -U siem -d sentinellite`)
- `api`: `4000` (`/api/v1`)
- `web`: `3000`

## 2. Build & Restart
- Full stack: `sudo docker-compose up --build -d`
- API only: `sudo docker-compose up --build -d api`
- Web only: `sudo docker-compose up --build -d web`
- Inspect logs: `sudo docker-compose logs api --tail=50`

## 3. Endpoint Verification
Verify API and Web health after any container rebuild:
```bash
TOKEN=$(curl -sS -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@sentinellite.local","password":"Sentinel@123"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

curl -sS -o /dev/null -w "OVERVIEW: %{http_code}\n" -H "Authorization: Bearer $TOKEN" http://localhost:4000/api/v1/overview
curl -sS -o /dev/null -w "WEB: %{http_code}\n" http://localhost:3000
```

## 4. Live Attack Simulation
Run the simulator inside the `api` container using a valid `sk_live_...` key:
```bash
sudo docker-compose exec -T -e SIEM_API_KEY=sk_live_... api node - < scripts/simulate-attack.mjs
```
