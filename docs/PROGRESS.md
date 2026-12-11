# Project Progress & Phase Plan (`docs/PROGRESS.md`)

**Current Phase:** Phase 6 — Hardening and Release (Completed)

---

## Phase 0: Kickoff (Planning Only)
- **Status:** `COMPLETED` (approved)
- **Deliverables:**
  - `docs/DECISIONS.md`
  - `docs/ARCHITECTURE.md`
  - `docs/DATA_MODEL.md`
  - `docs/API.md`
  - `docs/PROGRESS.md`
- **Acceptance Criteria:** All PRD ambiguities resolved; architecture, data model, indexes, API contracts, and phase plan documented and approved before writing application code.

---

## Phase 1: Foundation
- **Status:** `COMPLETED`
- **Tasks:**
  - Initialize `pnpm` monorepo (`apps/web`, `apps/api`, `packages/shared`) with strict TypeScript configs.
  - Configure ESLint, Prettier, and shared Zod/constants package.
  - Implement API env validation (fail-fast with clear message on missing vars), structured logger, MongoDB replica-set connection, `/api/v1/health`, and global `{ error: { code, message, details? } }` handler.
  - Set up Vitest + Supertest (API), Vitest + React Testing Library (Web), and Playwright skeleton.
  - Add GitHub Actions CI workflow (lint, typecheck, test, build) and `seed.ts` for initial manager.
  - Write `README.md` with fresh-clone setup instructions.
- **Acceptance Criteria:**
  - Fresh clone runs from `README.md`.
  - CI passes (lint, typecheck, tests, build).
  - Missing env variables fail startup with a clear, actionable error message.

---

## Phase 2: Auth, Roles, Properties
- **Status:** `COMPLETED`
- **Tasks:**
  - `auth` module: email/password login (argon2), Google OAuth ID token verification, invite creation/verification/acceptance/revocation, password reset, refresh/logout, `httpOnly` cookies + CSRF protection, auth rate limiting.
  - `users` module: list property users, deactivate/reactivate, reassign tenant unit.
  - `properties` module: CRUD for properties (with IANA timezone) and units, occupancy helper.
  - Role + ownership middleware and service-level checks.
  - Web UI: Login, Google OAuth button, Accept Invite, Forgot/Reset Password, Manager Property & Unit & Invite management views.
- **Acceptance Criteria:**
  - Integration tests prove each role (`TENANT`, `STAFF`, `MANAGER`) is allowed and denied correctly, including cross-user and cross-property access.
  - Uninvited Google users are rejected with `403`.
  - Deactivated users cannot authenticate or refresh.

---

## Phase 3: Maintenance Tickets (Must-Win)
- **Status:** `COMPLETED`
- **Tasks:**
  - `tickets` module: Cloudinary signed upload signature endpoint, create ticket (max 3 photos, 5MB, JPEG/PNG/WebP), list/filter/paginate tickets, get detail, assign staff, transition status (`PENDING -> IN_PROGRESS -> COMPLETED` only), append-only `history`, emit domain events.
  - Web UI: Tenant 360px-first ticket list, create ticket form (preserving form data on failed upload/submit), ticket detail with history; Staff queue; Manager triage board.
  - Sync: TanStack Query 20s polling (visible tab), refetch on focus, post-mutation invalidation.
- **Acceptance Criteria:**
  - Full `tenant -> manager -> staff` flow passes in Playwright at 360px and desktop widths.
  - Invalid status transitions return `409`; another user's/property's ticket cannot be read (`403`/`404`).
  - Failed upload or submission keeps form data intact.
  - Second browser session sees status changes within 30 seconds.

---

## Phase 4: Amenity Booking
- **Status:** `COMPLETED`
- **Tasks:**
  - `amenities` module: create/update/list amenities with local open/close hours, slot duration, max slots, advance days.
  - `bookings` module: availability calculation in property timezone, transactional booking + `BookingSlots` insertion (`{ amenityId, slotStart }` unique index -> `409` on conflict), transactional cancellation releasing slots.
  - Web UI: Tenant 360px amenity browser, date picker, slot selector, booking & cancellation; Manager amenity setup & schedule view.
- **Acceptance Criteria:**
  - Concurrency test: 20 simultaneous requests for the same slot yield **exactly 1 success (`201`) and 19 conflicts (`409`)**.
  - Partly overlapping multi-slot ranges are rejected.
  - Time zone and local day-boundary tests pass.

---

## Phase 5: Dashboards
- **Status:** `COMPLETED`
- **Tasks:**
  - `dashboard` module: tenant home summary; manager overview aggregating ticket counts by status, completion rate, average resolution time, unit occupancy, and amenity usage via existing module services, with property and date-range filters.
  - Web UI: Tenant home (360px-first); Manager KPI cards, breakdown charts/tables, filters, and loading/empty/error states.
- **Acceptance Criteria:**
  - Dashboard figures match seeded test data exactly.
  - Empty properties (0 units, 0 tickets, 0 bookings) display cleanly with zero `NaN`/division errors.

---

## Phase 6: Hardening and Release
- **Status:** `COMPLETED`
- **Tasks:**
  - Security review (OWASP checks, cookie/CSRF flags, rate limits, upload constraints, secret hygiene).
  - Accessibility pass (labels, keyboard navigation, contrast, non-color status indicators).
  - MongoDB index & query plan (`explain()`) review.
  - Load test with 150 units of realistic data (tickets, bookings, dashboards).
  - Error monitoring setup, MongoDB backup & restore drill, deployment & rollback guide.
- **Acceptance Criteria:**
  - p95 API response time `< 2s` under 150-unit realistic load.
  - No known high-severity security or accessibility issues.
  - Backup restore verified end-to-end; deployment steps verified on staging.

---

## Key Risks & Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| MongoDB standalone vs replica set in local/CI | Transactions fail without replica set | Use single-node replica set (`rs.initiate()`) in Docker Compose & CI service container from Phase 1. |
| Timezone & DST bugs in amenity slots | Wrong slot times or day-boundary leaks | Store all dates in UTC; use `luxon` or `date-fns-tz` with property's IANA timezone; test DST transitions in Phase 4. |
| Cloudinary upload failures on mobile | Tenant loses typed description/title | Upload photos prior to ticket submit and preserve all form state on error. |
| Cross-module coupling | Hard-to-maintain monolith | Enforce `routes -> controller -> service -> model` and service-only cross-module calls in code reviews. |
