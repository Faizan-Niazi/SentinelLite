# SentinelLite Fix Plan

Status convention: `- [ ]` = Not started.

## Critical

- [x] **QA-NEW-071 | `/applications` | Add shared API and form validation for application names and slugs, including trimmed names, length limits, lowercase-kebab slug rules, and duplicate-slug handling. | Critical | M | Dependencies: none | Work unit: Applications module + Applications page + registration DTO | Status: Completed**

## High

- [x] **QA-NEW-036 | `/login` | Associate email and password labels with their inputs and provide stable screen-reader field names. | High | S | Dependencies: none | Work unit: Login form accessibility | Status: Completed**
- [x] **QA-NEW-040/QA-NEW-041/QA-NEW-045 | `/events`, `/alerts`, `/incidents` | Replace or supplement click-only table-row navigation with keyboard-operable links or buttons. | High | M | Dependencies: none; each route shares existing row components but not a common abstraction | Work unit: Events, Alerts, and Incidents tables | Status: Completed**
- [ ] **QA-NEW-014 | `/alerts` | Ensure keyboard users can open alert rows and triage details; include a visible/focusable link action. | High | S | Dependencies: QA-NEW-041; shared alert-row fix should be implemented first | Work unit: Alerts table | Status: Not started**
- [x] **QA-NEW-020/QA-NEW-067/QA-NEW-068/QA-NEW-069 | `/rules` | Validate rule names, event types, thresholds, and windows consistently in the shared API DTO and frontend form; reject invalid values instead of silently substituting defaults. | High | M | Dependencies: none; API validation should be added before frontend-specific error handling | Work unit: Rules DTO + Rules page + Rules service | Status: Completed**
- [ ] **QA-NEW-022/QA-NEW-072 | `/applications` | Return clear field-specific duplicate slug and validation errors, using the shared registration DTO as the source of truth. | High | S | Dependencies: QA-NEW-071; frontend must consume the API result after the shared validation contract exists | Work unit: Applications module + Applications page | Status: Not started**
- [ ] **QA-NEW-008/QA-NEW-034/QA-NEW-050/QA-NEW-051 | `/applications` | Preserve the generated API key during the registration/rotation dialog and expose copy and key-generated feedback accessibly on narrow screens. | High | M | Dependencies: QA-NEW-071 for the registration contract; UI behavior depends on the final dialog state | Work unit: Applications dialog | Status: Not started**
- [ ] **QA-NEW-025 | `/` | Add explicit overview error and retry states for failed React Query requests so slow/offline loads do not appear as indefinite or usable skeletons. | High | M | Dependencies: none | Work unit: Overview page query states | Status: Not started**
- [ ] **QA-NEW-027/QA-NEW-029/QA-NEW-031/QA-NEW-033/QA-NEW-035 | `/events`, `/alerts`, `/incidents`, `/rules`, `/audit` | Make wide tables usable on small screens through responsive horizontal containers or compact row/card representations. | High | M | Dependencies: none; separate route components can share existing Card/Table primitives | Work unit: Responsive monitoring and management tables | Status: Not started**
- [ ] **QA-NEW-048 | `/rules` | Explicitly associate every rule form label with its input and expose validation constraints/accessibility names. | High | S | Dependencies: QA-NEW-020/QA-NEW-067/QA-NEW-068/QA-NEW-069; fields and validation must be defined before accessibility pass | Work unit: Create Rule dialog | Status: Not started**
- [ ] **QA-NEW-056 | `/events` | Add a practical search-length limit in both API query handling and the event search input to prevent oversized queries. | High | S | Dependencies: none; shared limits may be added to the Events DTO/query contract, or deferred to frontend-only if no DTO exists | Work unit: Events search | Status: Not started**
- [ ] **QA-NEW-063 | `/incidents` | Add title and description bounds to the incident DTO and form, preventing oversized or layout-breaking incident records. | High | S | Dependencies: none; API bounds should precede UI max-length attributes | Work unit: Create Incident form + incident DTO | Status: Not started**
- [ ] **QA-NEW-028/QA-NEW-032 | `/events`, `/incidents` | Improve mobile filter/drawer behavior, including loading/empty facet feedback and scroll affordances. | High | M | Dependencies: none; depends on existing facet and drawer implementations | Work unit: Events filters + incident drawer | Status: Not started**

## Medium

- [x] **QA-NEW-002/QA-NEW-037 | `/login` | Announce login failures accessibly and associate the error with the email/password fields. | Medium | S | Dependencies: QA-NEW-036; stable field IDs are needed before linking the error state | Work unit: Login form | Status: Completed**
- [ ] **QA-NEW-010 | `/login` | Prevent repeat submissions and expose a reliable loading/retry state while authentication is in progress. | Medium | S | Dependencies: none | Work unit: Login form | Status: Not started**
- [ ] **QA-NEW-053/QA-NEW-054 | `/login` | Normalize/validate email input consistently and keep invalid credentials distinct from malformed input where security policy allows. | Medium | S | Dependencies: QA-NEW-036 and QA-NEW-037; field semantics first | Work unit: Login form + Auth DTO | Status: Not started**
- [ ] **QA-NEW-003/QA-NEW-011/QA-NEW-039 | `/` | Add overview error/loading/empty states and text-alternative handling for panels and charts. | Medium | M | Dependencies: QA-NEW-025; error handling should be established before accessibility refinement | Work unit: Overview page | Status: Not started**
- [ ] **QA-NEW-004/QA-NEW-012/QA-NEW-013 | `/events` | Stabilize event loading, stale-result messaging, and keyboard/drawer behavior. | Medium | M | Dependencies: QA-NEW-040 for keyboard behavior; loading state work is independent | Work unit: Events page | Status: Not started**
- [ ] **QA-NEW-057/QA-NEW-058 | `/events` | Normalize filter values and reject unsupported unknown filter options with clear feedback rather than silent unmatched results. | Medium | S | Dependencies: QA-NEW-056 for query bounds; API filter semantics may remain exact-match | Work unit: Events search/filter API | Status: Not started**
- [ ] **QA-NEW-005/QA-NEW-015/QA-NEW-059 | `/alerts` | Decide on server pagination versus local filtering and apply one consistent limit/query contract; if the data set is intended to remain small, document and enforce that assumption. | Medium | M | Dependencies: QA-NEW-056 establishes a general search-bound policy but is not strictly required; server pagination should precede frontend pagination changes | Recommended: server-side pagination for the alert table. Work unit: Alerts API + Alerts page | Status: Not started**
- [ ] **QA-NEW-060 | `/alerts` | Clarify repeated alert deduplication behavior so analysts do not confuse separate detections; recommend preserving explicit status/disposition and cooldown semantics already observed. | Medium | M | Dependencies: detection/deduplication contract must be defined before UI presentation changes | Work unit: Detection service + Alerts page | Status: Not started**
- [ ] **QA-NEW-016/QA-NEW-062 | `/alerts/[id]` | Add confirmation or a pre-escalation title/priority review before creating an incident. | Medium | S | Dependencies: none | Work unit: Alert detail escalation dialog/action | Status: Not started**
- [ ] **QA-NEW-017 | `/alerts/[id]` | Prevent conflicting triage state combinations or make them explicit in the update contract. | Medium | S | Dependencies: none | Work unit: Alert update DTO + triage dialog | Status: Not started**
- [ ] **QA-NEW-043/QA-NEW-044 | `/alerts/[id]` | Associate triage/comment controls with validation and success/failure announcements. | Medium | S | Dependencies: QA-NEW-041 for alert navigation; API comment limits and mutation states are prerequisites | Work unit: Alert detail triage UI | Status: Not started**
- [ ] **QA-NEW-061 | `/alerts/[id]` | Add bounded comment validation and wire frontend/API limits to the existing comment DTO. | Medium | S | Dependencies: QA-NEW-043 for announced validation but fix the DTO first | Work unit: Alert comment DTO + detail page | Status: Not started**
- [ ] **QA-NEW-006/QA-NEW-018/QA-NEW-019 | `/incidents` | Add incident empty/loading/error context and efficient list navigation/search/filtering. | Medium | M | Dependencies: QA-NEW-045 for keyboard navigation; list behavior can otherwise proceed independently | Work unit: Incidents page | Status: Not started**
- [ ] **QA-NEW-064/QA-NEW-066 | `/incidents` | Add length limits and whitespace-only validation to incident descriptions/comments, in both API DTO and form. | Medium | S | Dependencies: QA-NEW-063 for title/description constraints; shared DTO should be fixed before frontend validation | Work unit: Incident DTOs + incident drawer | Status: Not started**
- [ ] **QA-NEW-065 | `/incidents` | Verify assignment IDs exist and belong to valid users before updating an incident. | Medium | S | Dependencies: none; the available user endpoint can supply assignment options | Work unit: Incidents service/update DTO | Status: Not started**
- [ ] **QA-NEW-046/QA-NEW-047 | `/incidents` | Associate incident detail select labels with controls and confirm drawer focus/heading behavior. | Medium | S | Dependencies: QA-NEW-045; drawer navigation should be corrected first | Work unit: Incident detail drawer | Status: Not started**
- [ ] **QA-NEW-021/QA-NEW-049/QA-NEW-070 | `/rules` | Add confirmation/disabled pending states for rule toggle and delete actions and provide a clear accessible delete name. | Medium | S | Dependencies: QA-NEW-048 for form/accessibility conventions; destructive-action behavior is independent | Work unit: Rules table/dialog | Status: Not started**
- [ ] **QA-NEW-042 | `/alerts` | Ensure row summaries include severity, status, title, disposition, and age in a consistent accessible text structure. | Medium | S | Dependencies: QA-NEW-041 | Work unit: Alerts table | Status: Not started**
- [ ] **QA-NEW-007 | `/rules` | Identify supported event types in the form or document that free-form event types are permitted; recommend the existing event-type catalog with a constrained select if catalog entries are finite. | Medium | S | Dependencies: QA-NEW-068; the event-type contract must first be defined | Work unit: Create Rule form | Status: Not started**
- [ ] **QA-NEW-009/QA-NEW-023/QA-NEW-073 | `/audit` | Add audit search/filter/pagination or a bounded recent-log view with clear result counts and expandable long details. | Medium | M | Dependencies: none; database query indexes should follow if server pagination is selected | Work unit: Audit API + Audit page | Status: Not started**
- [ ] **QA-NEW-024 | `/login` | Add an API timeout/retry/progress state for slow connections. | Medium | S | Dependencies: QA-NEW-010 | Work unit: Login form | Status: Not started**
- [ ] **QA-NEW-026/QA-NEW-030 | `/`/`/alerts/[id]` | Improve narrow-screen chart/detail vertical layout and ensure persistent navigation/actions without excessive scrolling. | Medium | M | Dependencies: QA-NEW-025 for overview loading behavior; detail layout work is independent | Work unit: Overview charts + Alert detail page | Status: Not started**
- [ ] **QA-NEW-038 | `/login` | Set initial focus to the email field or page heading on login load. | Low | S | Dependencies: QA-NEW-036 | Work unit: Login page | Status: Not started**
- [ ] **QA-NEW-052 | `/audit` | Display full audit target identifiers on detail/expanded view without breaking table layout. | Medium | S | Dependencies: QA-NEW-009/QA-NEW-023 if audit pagination/detail UI is implemented | Work unit: Audit table | Status: Not started**
- [ ] **QA-NEW-001 | `/login` | Replace placeholder-only credential guidance with concise sign-in guidance and demo credential behavior. | Low | S | Dependencies: none | Work unit: Login page copy | Status: Not started**

## Low

- [ ] **QA-NEW-055 | `/` | Truncate or wrap malformed/long source IP values safely in overview cards. | Low | S | Dependencies: none | Work unit: Overview top-IP panel | Status: Not started**
- [ ] **QA-NEW-038 | `/login` | Set initial focus to email or the login heading for assistive-technology users. | Low | S | Dependencies: QA-NEW-036 | Work unit: Login page | Status: Not started**

## Ambiguity Decisions

- **Application slugs:** Recommend normalized lowercase-kebab slugs and validation in `RegisterApplicationDto`; option A reject malformed slugs, option B silently normalize. Reject is selected to avoid unexpected identities.
- **Rule event types:** Recommend matching against the existing event-type catalog if it is intended to be finite, otherwise keep free text but document exact-match behavior and add max length.
- **Alert pagination:** Recommend server-side pagination for auditability and scale; browser-only filtering is not suitable for large datasets.
- **Alert escalation:** Recommend a confirmation step with title/priority review rather than immediate incident creation.
- **Missed loading failures:** Recommend explicit React Query error states rather than adding a new global abstraction.
- **No existing checklist:** Severity and scope are based on the 73 findings from the prior simulated review; live checklist items may supersede these estimates.

## Summary

| Severity | Item count |
|---|---:|
| Critical | 1 |
| High | 12 work units covering 20 IDs |
| Medium | 27 work units covering 42 IDs |
| Low | 3 work units covering 4 IDs |
| **Total work units** | **43** |

| Effort | Work-unit count |
|---|---:|
| S | 29 |
| M | 14 |
| L | 0 |

### Longest Dependency Chains

1. **QA-NEW-036 → QA-NEW-002/QA-NEW-037 → QA-NEW-053/QA-NEW-054 → QA-NEW-010/QA-NEW-024 → QA-NEW-038**
   Login field semantics lead to error semantics, credential validation, submission behavior, slow-network handling, and final focus management.

2. **QA-NEW-071 → QA-NEW-022/QA-NEW-072 → QA-NEW-008/QA-NEW-050/QA-NEW-051**
   Application registration validation precedes duplicate-field errors and API-key dialog behavior.

3. **QA-NEW-040/QA-NEW-041/QA-NEW-045 → route-specific keyboard fixes → detail drawers/focus handling**
   Table semantics must be fixed before detail navigation and in-drawer accessibility behavior can be completed.

4. **QA-NEW-020/QA-NEW-067/QA-NEW-068/QA-NEW-069 → QA-NEW-048/QA-NEW-007/QA-NEW-021/QA-NEW-070**
   Shared rule validation precedes form accessibility and destructive-action refinements.

5. **QA-NEW-025 → QA-NEW-003/QA-NEW-039/QA-NEW-026**
   Overview request and error states precede its loading, accessibility, and mobile-layout pass.
