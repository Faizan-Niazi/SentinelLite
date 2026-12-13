---
name: ponytail-review
description: >-
  Code review focused strictly on hunting over-engineering, reinvented standard libraries,
  unnecessary dependencies, speculative abstractions, and dead flexibility.
---

# Ponytail Code Review Checklist

When reviewing any diff or module in SentinelLite:
1. **Flag over-engineering:** Identify premature abstractions, single-use helper wrappers, or multi-layer indirection that can be inlined cleanly.
2. **Flag reinvented built-ins:** Replace custom utilities where TypeScript, Node 20, Prisma, or NestJS already provides it natively.
3. **Flag dead flexibility:** Remove unused parameters, unreferenced DTO fields, and dead branches.
4. **Verify minimalism:** Keep changes surgical, readable, and strictly scoped to the user's request.
