---
trigger: always_on
---

# Design System Strictness (Project Athena Guardrails)

Before writing or modifying any file in `apps/web`:
1. Read `.context/design-tokens.toon`, `.context/visual-language.md`, and `.context/anti-patterns.md`.
2. **STRICTLY FORBIDDEN:** Arbitrary hex colors (e.g. `#333`, `#00ff00`), neon/glow shadows, purple gradients, or magic pixel padding/font sizes. You MUST use semantic tokens (`bg-background`, `bg-card`, `border-border`, `text-primary`, `text-muted-foreground`, `severity-*`).
3. **STRICTLY REQUIRED:** Reuse primitives from `apps/web/src/components/ui/*` (`Card`, `Button`, `Input`, `Dialog`, `Drawer`, `Table`, `Badge`, `Skeleton`) and domain badges from `apps/web/src/components/badges.tsx`.
4. **Motion & Interaction:** Keep transitions subtle (`transition-colors`, `duration-200`) and functional — explain state changes (slide-over drawers, hover states) without decorative animations.
