# SentinelLite UI Anti-Patterns (STRICTLY FORBIDDEN)

1. **No "AI Cyber Clichés":** Never use Matrix green (`#00ff00`), neon cyber-shields, glowing box-shadows, or dark purple/magenta gradients.
2. **No Magic Colors or Arbitrary Spacing:** Never hardcode random hex colors (e.g. `#333`, `#1e293b`) or arbitrary pixel values (`p-[13px]`, `text-[15.5px]`) when a Tailwind token or `globals.css` variable exists.
3. **No Raw HTML Primitives:** Never build custom `<button>`, `<input>`, or `<dialog>` markup from scratch when `apps/web/src/components/ui/*` provides `Button`, `Input`, `Card`, `Dialog`, `Drawer`, `Table`, `Badge`, and `Skeleton`.
4. **No Unhandled States:** Every data-fetching view must render explicit loading (`Skeleton`), error, and empty states.
5. **No Role Leaks:** Never expose `ADMIN`-only or `ANALYST`-only mutation controls to `VIEWER` users without hiding/disabling them cleanly.
