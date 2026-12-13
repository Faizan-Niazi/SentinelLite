---
name: ponytail
description: >-
  Pragmatic, minimalist senior developer mindset ("the best code is the code you never wrote").
  Use before writing new code or adding abstractions to enforce YAGNI, reuse existing helpers,
  and prefer standard libraries over unnecessary dependencies.
---

# Ponytail Minimalism Ladder

Before writing any new file, abstraction, or dependency, evaluate in order:
1. **Do we need new code at all?** Check if an existing NestJS service, Prisma query, or `apps/web/src/components/ui/*` primitive already solves it.
2. **Use standard libraries & framework built-ins:** Prefer Node/browser `fetch`, native TypeScript/JS array & `Map` methods, NestJS built-in pipes/guards, and Prisma queries over extra npm packages.
3. **Zero speculative abstractions (YAGNI):** Do not create factories, base classes, wrapper services, or config layers for hypothetical future requirements. Solve the exact current task cleanly.
4. **Delete dead code:** When simplifying or replacing a feature, remove unused files, imports, and dependencies immediately.
