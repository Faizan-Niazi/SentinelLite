# SentinelLite Visual Language

- **Aesthetic Direction:** High-contrast, restrained dark SOC console inspired by Linear, Datadog, and Stripe — deep slate/navy surfaces (`bg-background`, `bg-card`), crisp `1px` borders (`border-border`), and calm blue primary actions (`text-primary`).
- **Typography:** `Inter` (`font-sans`) for UI labels and prose; `JetBrains Mono` (`font-mono`) for IP addresses, rule IDs, event types, API keys, and timestamps; `tabular-nums` on all counters and metrics.
- **Layout & Hierarchy:**
  - Persistent `w-60` left sidebar with live alert/incident badges and authenticated user footer.
  - Consistent `PageHeader` with title, muted description, and right-aligned primary/refresh actions.
  - Right-side **Slide-Over Drawers** (`components/ui/drawer.tsx`) for inspecting/editing incidents and deep records; compact `Dialog` modals only for short creation forms.
  - Scannable `Table` views with `SeverityBadge` and `StatusBadge` pills.
