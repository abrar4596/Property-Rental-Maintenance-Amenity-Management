# Phase Prompts

Paste one prompt at a time. Start a fresh agent task for each phase.

## 1. Kickoff (Phase 0, planning only)

```text
Act as the lead architect defined in AGENTS.md. Read AGENTS.md and docs/PRD.md fully.

Do NOT write application code yet. Produce:
1. docs/DECISIONS.md: every ambiguity or gap in the PRD, each with your recommended
   default. Start from these proposed defaults and tell me if any is a bad idea:
   - Manager and Owner are one role in v1.
   - Accounts are invite-only; the first manager is created by a seed script.
   - A manager may own several properties; a tenant belongs to one unit.
   - Only managers assign tickets; assigned staff or the manager change status.
   - No ticket reopening in v1; a recurrence is a new ticket.
   - Up to 3 photos per ticket, 5 MB each, JPEG/PNG/WebP.
   - Amenities have opening hours and fixed slot length; one booking per slot.
   - Tenants can cancel their own future bookings.
   - Occupancy means units with an active tenant divided by total units.
   - Resolution time runs from ticket creation to completion.
   - Satisfaction score (4.0/5) is collected by an external survey in v1.
2. docs/ARCHITECTURE.md: folder structure, auth flow, upload flow, sync strategy.
3. docs/DATA_MODEL.md: Users, Properties, Units, MaintenanceRequests, ticket history,
   Amenities, AmenityBookings, BookingSlots, with indexes.
4. docs/API.md: endpoints, request/response shapes, allowed roles, error codes.
5. docs/PROGRESS.md: phases, tasks, acceptance criteria, risks.

Then stop and wait for my approval.
```

## 2. Reusable phase prompt

```text
Execute Phase [N]: [NAME] as described below and in docs/PROGRESS.md.

Step 1 - Plan: read the docs, run the existing tests (if any), then list tasks, files,
API/schema changes, risks and how you will test. Wait for my "approved".
Step 2 - Build: one vertical slice at a time (model -> service -> API -> UI -> tests).
Step 3 - Verify: lint, typecheck, all tests, build. Test the UI in the browser at
360px and desktop width. Re-check earlier phases for regressions.
Step 4 - Report: what was built, test results, acceptance criteria (pass/fail with
evidence), manual steps for me, known limitations. Update docs/PROGRESS.md.

Do not start the next phase.

Scope and acceptance criteria:
[PASTE THE PHASE BLOCK HERE]
```

## 3. Phase blocks

### Phase 1: Foundation
Scope: monorepo, TypeScript strict, lint/format, env validation, database connection,
health endpoint, error handling, logging, test setup, CI, seed script.
Done when: a fresh clone runs from the README; CI passes; missing env variables fail
with a clear message.

### Phase 2: Auth, roles, properties
Scope: email/password, Google OAuth, invites, password reset if approved in
DECISIONS.md, role and ownership middleware, properties, units, assigning tenants.
Done when: tests prove each role is allowed and denied correctly, including cross-user
and cross-property access; uninvited Google users are rejected.

### Phase 3: Maintenance tickets (must-win)
Scope: create ticket with photos, assignment, status flow, history, tenant list and
detail, staff queue, manager triage board, polling/focus/post-action sync.
Done when: the full tenant -> manager -> staff flow passes in Playwright; invalid
transitions are rejected; another user's ticket cannot be read; a failed upload keeps
the form data; a second session sees changes within 30 seconds.

### Phase 4: Amenity booking
Scope: amenity setup, availability by date, book, cancel, tenant and manager schedules.
Done when: 20 simultaneous requests for one slot give exactly 1 success and 19 `409`s;
partly overlapping ranges are rejected; time zone and day-boundary tests pass.

### Phase 5: Dashboards
Scope: tenant home; manager overview with ticket counts, average resolution time,
completion rate, occupancy and amenity usage; filters.
Done when: figures match seeded test data exactly; empty properties display correctly.

### Phase 6: Hardening and release
Scope: security review, accessibility pass, index and query review, load test with
150 units of realistic data, error monitoring, backups, deployment and rollback guide.
Done when: p95 API response is under 2s; no known high-severity issues; a restore from
backup has been tried; deployment steps are verified on staging.

## 4. Bug-fix prompt

```text
Bug: [what happened]. Expected: [what should happen]. Steps: [how to reproduce].
First reproduce it with a failing test. Explain the root cause and wait for approval.
Then make the smallest fix, run all checks, and report the results.
```
