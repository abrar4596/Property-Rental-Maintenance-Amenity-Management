# Architectural & Product Decisions (`docs/DECISIONS.md`)

This document resolves ambiguities and gaps in [PRD.md](../PRD.md) and refines [AGENTS.md](../AGENTS.md) for v1. All decisions below are **proposed for approval** in Phase 0.

> **Note on PRD location:** `AGENTS.md` references `docs/PRD.md`, while the PRD currently lives at `PRD.md` in the repository root. We will keep `PRD.md` at the root unless you prefer moving it to `docs/PRD.md`.

---

## 1. Evaluation of Proposed Defaults

All 11 proposed defaults from `PHASE_PROMPTS.md` are **sound for v1**—none are bad ideas. Below is each default with minor edge-case refinements:

| # | Proposed Default | Assessment | v1 Refinement / Edge-Case Rule |
|---|---|---|---|
| 1 | Manager and Owner are one role in v1. | **Good** | Single role `MANAGER`. Avoids duplicate permission trees while matching the PRD's "Property Managers & Owners" persona. |
| 2 | Tenants may self-register; the first manager is created by a seed script. | **Approved** | Public email/password registration creates only unassigned `TENANT` accounts. Managers and staff remain invite-controlled; a CLI/seed script bootstraps the initial `MANAGER`. A manager links a registered tenant by email to a unit in a property they own. |
| 3 | A manager may own several properties; a tenant belongs to one unit. | **Good** | A `TENANT` belongs to **at most one active unit** at a time (a `STAFF` member belongs to one or more assigned properties). A unit may have 0, 1, or multiple active tenants (e.g., roommates); occupancy counts units with `>= 1` active tenant. |
| 4 | Only managers assign tickets; assigned staff or the manager change status. | **Good** | Staff cannot self-assign or reassign tickets. Only the assigned `STAFF` member or the property's `MANAGER` can advance status. |
| 5 | No ticket reopening in v1; a recurrence is a new ticket. | **Good** | Enforces the strict `PENDING -> IN_PROGRESS -> COMPLETED` state machine. |
| 6 | Up to 3 photos per ticket, 5 MB each, JPEG/PNG/WebP. | **Good** | Validated both client-side and server-side (via Cloudinary signed upload parameters + API schema validation). |
| 7 | Amenities have opening hours and fixed slot length; one booking per slot. | **Good** | A booking may span 1 or more consecutive slots (within a single local calendar day of the property), and each slot is stored as a `BookingSlot` document with a unique index on `{ amenityId, slotStart }`. |
| 8 | Tenants can cancel their own future bookings. | **Good** | Tenants can cancel their own `CONFIRMED` bookings **strictly before `startTime`** (cannot cancel past or already-started bookings). Managers can cancel any future booking on their properties. |
| 9 | Occupancy means units with an active tenant divided by total units. | **Good** | `occupiedUnits / totalUnits`. If `totalUnits === 0`, occupancy rate is `0` (avoiding division by zero). |
| 10 | Resolution time runs from ticket creation to completion. | **Good** | Computed as `completedAt - createdAt` for `COMPLETED` tickets only. Average resolution time is the mean across completed tickets in the selected filter/property. |
| 11 | Satisfaction score (4.0/5) is collected by an external survey in v1. | **Good** | Keeps v1 free of survey builders; tracked outside the app. |

---

## 2. Additional PRD Gaps & Recommended Defaults

### 2.1 Authentication, Invites & Password Reset
- **D1 — Tenant registration and invite lifecycle:** Anyone may create an email/password account with the fixed role `TENANT`; self-registration never accepts a role, property, or unit. New tenants begin unassigned. A manager can link an active unassigned tenant by email to an active unit in a property they own. Managers and staff are created only through a valid single-use invite; the first manager is bootstrapped by the seed script. Invites are scoped to an email and role (`TENANT`, `STAFF`, or `MANAGER`), plus `propertyId` and (for `TENANT`) `unitId` when applicable. Invites expire after **7 days**. Managers can revoke pending invites or resend (which invalidates the previous token and issues a new 7-day token).
- **D2 — Google OAuth linking:** We verify `email_verified === true` from Google's ID token and match by normalized lowercase email against an existing `User` or a valid pending `Invite`. Existing accounts can link Google by verified email; new Google identities still require a valid invite and uninvited Google registration is rejected with `403 FORBIDDEN`.
- **D3 — Password reset:** **Include** a simple email-token password reset flow (`POST /auth/forgot-password` + `POST /auth/reset-password`) with a 1-hour single-use hashed token. In local/dev without SMTP configured, log the reset link/token to the server logger (never in API responses in production). *Rationale:* Without password reset, locked-out email/password users require manual DB intervention.
- **D4 — Session & CSRF mechanism:** Use **stateless JWT in `httpOnly`, `Secure` (in prod), `SameSite=Lax` cookies** (access token 15m + refresh token 7d in `httpOnly` cookie, or single 24h sliding session cookie) paired with **double-submit CSRF token** (`X-CSRF-Token` header matching a readable `csrf_token` cookie) on all state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`).
- **D5 — Account deactivation:** Managers can deactivate (`isActive: false`) a tenant or staff account. Deactivated users cannot log in or refresh sessions; their historical tickets and bookings remain intact for auditability.

### 2.2 Properties, Units & Staff Scoping
- **D6 — Property time zone:** Every `Property` stores an IANA time zone string (e.g., `America/New_York`, `Asia/Kolkata`, default `UTC`). All timestamps are stored in UTC; amenity opening hours and day boundaries are evaluated in the **property's local time zone**.
- **D7 — Staff property assignment:** A `STAFF` user is scoped to one `propertyId` (or an array `propertyIds` of properties owned by the inviting manager). Default: `STAFF` belongs to a single `propertyId` set on their invite, and can only be assigned tickets for that property.
- **D8 — Unit management:** Units have a `unitNumber` (unique per `propertyId`), optional `floor`/`label`, and `isActive` flag. Deleting a unit with existing tickets/tenants is disallowed; deactivate instead.

### 2.3 Maintenance Tickets
- **D9 — Ticket fields:** Each ticket has `title` (max 120 chars), `description` (max 2000 chars), `category` (`PLUMBING | ELECTRICAL | APPLIANCE | HVAC | GENERAL`), `priority` (`LOW | MEDIUM | HIGH | URGENT`, default `MEDIUM`), `photos` (0–3 Cloudinary references), `status` (`PENDING | IN_PROGRESS | COMPLETED`), `unitId`, `propertyId`, `createdBy` (tenant), and optional `assignedTo` (staff).
- **D10 — Who can create tickets:** Primarily `TENANT` (for their own unit). A `MANAGER` may also create a ticket on behalf of a unit if needed (e.g., tenant called in). `STAFF` cannot create tickets.
- **D11 — Ticket history:** Store an append-only `history` array (or `TicketHistory` subdocuments/collection) recording `{ action, fromStatus?, toStatus?, actorId, actorRole, assignedTo?, note?, timestamp }` on creation, assignment/reassignment, and status transitions.
- **D12 — Optional staff/manager completion note:** Allow an optional `note` (max 500 chars) when transitioning status, recorded in ticket history. No full threaded chat/comments in v1 to avoid scope creep.
- **D13 — Cloudinary upload orphan handling:** Client uploads directly to Cloudinary using a short-lived signed upload signature from `GET /api/v1/uploads/signature` (scoped to folder `tickets/<propertyId>` with `max_file_size: 5242880` and `allowed_formats: ['jpg', 'jpeg', 'png', 'webp']`). Ticket creation validates that returned `publicId`s match the property folder prefix. If ticket submission fails on the client, form state is preserved so the user can retry without re-uploading.

### 2.4 Amenities & Bookings
- **D14 — Amenity configuration:** Each `Amenity` belongs to a `propertyId` and defines: `name`, `description`, `openTime` (`"HH:mm"` in property local time, e.g., `"06:00"`), `closeTime` (`"HH:mm"`, e.g., `"22:00"`), `slotDurationMinutes` (integer, e.g., `30` or `60`, must evenly divide the open window or slots are generated from `openTime` while `slotEnd <= closeTime`), `maxSlotsPerBooking` (default `2`, e.g. up to 2 hours for 60-min slots), `advanceBookingDays` (default `14`), and `isActive`.
- **D15 — Same-day / overnight hours:** In v1, amenity opening hours are within a single calendar day (`openTime < closeTime`, e.g., `06:00` to `22:00`). Overnight hours (e.g. `22:00` to `02:00`) are out of scope for v1.
- **D16 — Booking rules:**
  - Bookings must start in the future (`slotStart > now`) and within `advanceBookingDays` in the property's local time zone.
  - Requested `[startTime, endTime)` must align exactly to slot boundaries and fall within `[openTime, closeTime]` for that local date.
  - Overlap is prevented atomically by inserting `BookingSlot` documents (`{ amenityId, bookingId, slotStart, slotEnd }`) inside a MongoDB multi-document transaction with a unique index on `{ amenityId, slotStart }`. Duplicate key (`11000`) returns `409 CONFLICT`.

### 2.5 API, Pagination & Error Handling
- **D17 — Pagination:** All list endpoints use cursor-free offset pagination (`?page=1&limit=20`, `limit` max `100`) returning `{ data: [...], pagination: { page, limit, total, totalPages } }`.
- **D18 — Error format:** Strictly `{ error: { code: string, message: string, details?: unknown } }` as required by `AGENTS.md`.
- **D19 — Soft delete / Archival:** Entities (`Property`, `Unit`, `Amenity`, `User`) use `isActive: boolean` rather than hard deletion so historical tickets and bookings never lose referential integrity.
