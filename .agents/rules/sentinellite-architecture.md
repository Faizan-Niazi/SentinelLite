---
trigger: always_on
---

# SentinelLite Architecture & Engineering Rules

## 1. Docker-First Environment & Port Discipline
All services run inside Docker via `docker-compose.yml`. Never start conflicting local servers on these ports:
- **PostgreSQL (`postgres`):** Port `5432` (internal host `postgres:5432`, database `sentinellite`, user `siem`)
- **NestJS API (`api`):** Port `4000` (global prefix `/api/v1`, `http://localhost:4000/api/v1`)
- **Next.js Web (`web`):** Port `3000` (`http://localhost:3000`, `NEXT_PUBLIC_API_URL=http://localhost:4000`)

When modifying backend or frontend code, rebuild and restart only the affected container(s):
- Backend changes: `sudo docker-compose up --build -d api`
- Frontend changes: `sudo docker-compose up --build -d web`
- Schema changes: `apps/api/prisma/schema.prisma` is pushed on `api` startup via `npx prisma db push --skip-generate`.

## 2. Strict TypeScript Contracts
- Backend (`apps/api`) DTOs (`class-validator`), Prisma models (`apps/api/prisma/schema.prisma`), and Frontend (`apps/web/src/lib/types.ts`) must stay strictly synchronized.
- Never use `any` for API response shapes in frontend components; define explicit interfaces in `apps/web/src/lib/types.ts` matching NestJS response payloads.
- All protected endpoints must enforce `JwtGuard` and `RolesGuard` (`ADMIN`, `ANALYST`, `VIEWER`); ingestion endpoints (`/api/v1/logs`, `/api/v1/events`) must enforce `ApiKeyGuard` (`Authorization: Bearer sk_live_...`).

## 3. Tailored Tailwind & Next.js Design System
- Use the dark SOC design tokens defined in `apps/web/src/app/globals.css` and `apps/web/tailwind.config.ts` (`bg-card`, `bg-background`, `border-border`, `text-primary`, `severity-critical`, `severity-high`, `severity-medium`, `severity-low`).
- Reuse shared UI primitives from `apps/web/src/components/ui/*` (`Card`, `Button`, `Input`, `Dialog`, `Table`, `Badge`, `Skeleton`) and domain badges from `apps/web/src/components/badges.tsx` (`SeverityBadge`, `StatusBadge`, `ApplicationBadge`).
- Keep App Router pages client-interactive with `@tanstack/react-query` and `api()` from `apps/web/src/lib/api.ts`.
