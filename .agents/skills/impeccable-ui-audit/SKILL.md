---
name: impeccable-ui-audit
description: >-
  Audit and refine SentinelLite's existing Next.js + shadcn/ui + Tailwind interface
  against Project Athena tokens, Linear/Datadog clarity, and anti-cliché rules.
---

# Impeccable UI Audit & Refinement Workflow

1. **Load Context:** Read `.context/design-tokens.toon`, `.context/visual-language.md`, and `.context/anti-patterns.md`.
2. **Inspect Target Page:** Check spacing, visual hierarchy, typography (`font-sans` vs `font-mono` + `tabular-nums`), empty/error/loading states, and role-based control visibility.
3. **Apply Surgical Refinements:**
   - Use `Drawer` (`components/ui/drawer.tsx`) for multi-section detail views and timelines.
   - Keep filter bars compact and aligned on a single row where possible.
   - Ensure zero `any` types — import contracts from `apps/web/src/lib/types.ts`.
4. **Verify in Docker:** Rebuild `web` (`sudo docker-compose up --build -d web`) and confirm `http://localhost:3000` renders cleanly.
