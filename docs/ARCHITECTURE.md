# System Architecture (`docs/ARCHITECTURE.md`)

## 1. Architectural Style
The platform is a **modular monolith** in a TypeScript monorepo (`pnpm` workspaces):
- **`apps/web`**: React + Vite SPA, TypeScript (strict), Tailwind CSS, React Router, TanStack Query.
- **`apps/api`**: Node.js + Express REST API under `/api/v1`, TypeScript (strict), Mongoose (MongoDB replica set).
- **`packages/shared`**: Shared Zod validation schemas, TypeScript types/DTOs, and domain constants (roles, ticket statuses, error codes) consumed by both `apps/web` and `apps/api`.

No microservices, message queues, or external caches are used in v1.

---

## 2. Folder Structure

```text
.
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── config/          # env validation (Zod), db connection, logger, cloudinary
│   │   │   ├── events/          # typed in-process domain EventEmitter (v1.1 WS-ready)
│   │   │   ├── middleware/      # auth, rbac, csrf, rateLimit, validate, errorHandler
│   │   │   ├── modules/
│   │   │   │   ├── auth/        # routes, controller, service, invite/reset models
│   │   │   │   ├── users/       # routes, controller, service, user model
│   │   │   │   ├── properties/  # routes, controller, service, property & unit models
│   │   │   │   ├── tickets/     # routes, controller, service, ticket model, upload signature
│   │   │   │   ├── amenities/   # routes, controller, service, amenity model
│   │   │   │   ├── bookings/    # routes, controller, service, booking & slot models
│   │   │   │   └── dashboard/   # routes, controller, service (aggregates via services)
│   │   │   ├── scripts/         # seed.ts (first manager + optional demo dataset)
│   │   │   ├── app.ts           # Express app wiring
│   │   │   └── server.ts        # HTTP server + graceful shutdown
│   │   └── tests/               # Vitest + Supertest integration & unit tests
│   └── web/
│       ├── src/
│       │   ├── api/             # typed fetch client (CSRF header, credentials: 'include')
│       │   ├── components/      # UI primitives, layout, status badges, state views
│       │   ├── features/
│       │   │   ├── auth/        # Login, Google OAuth, Accept Invite, Reset Password
│       │   │   ├── maintenance/ # Tenant ticket list/create/detail, Staff queue, Manager board
│       │   │   ├── amenities/   # Amenity availability calendar, booking modal, schedules
│       │   │   └── dashboard/   # Tenant home, Manager KPI overview & property/unit admin
│       │   ├── hooks/           # useAuth, polling/visibility helpers
│       │   ├── routes/          # React Router + role guards
│       │   └── main.tsx
│       └── e2e/                 # Playwright critical-flow tests
├── packages/
│   └── shared/
│       └── src/
│           ├── schemas/         # Zod schemas (auth, properties, tickets, amenities, bookings)
│           ├── constants/       # Roles, TicketStatus, BookingStatus, ErrorCodes
│           └── types/           # Inferred TS types
├── docs/
│   ├── DECISIONS.md
│   ├── ARCHITECTURE.md
│   ├── DATA_MODEL.md
│   ├── API.md
│   └── PROGRESS.md
├── AGENTS.md
├── PRD.md
└── PHASE_PROMPTS.md
```

### Module Boundaries
Every backend module follows `routes -> controller -> service -> model`:
- **Routes**: Express router, rate-limiters, auth/role middleware, Zod request validation.
- **Controller**: Extracts validated `req.body` / `req.params` / `req.query` and `req.user`, calls service, formats HTTP response. Zero business logic.
- **Service**: Enforces business rules, ownership checks, MongoDB transactions, and emits domain events.
- **Model**: Mongoose schema, indexes, and persistence helpers.
- **Cross-module rule**: Module A may call Module B's **service** only—never import Module B's Mongoose model directly.

---

## 3. Authentication & Security Flow

### 3.1 Session & CSRF
1. On login or registration (`POST /api/v1/auth/login`, `POST /api/v1/auth/register`, `POST /api/v1/auth/google`, or `POST /api/v1/auth/accept-invite`), the API issues:
   - `access_token` (JWT, 15 min, `httpOnly`, `Secure` in prod, `SameSite=Lax`, `Path=/`).
   - `refresh_token` (JWT or opaque token hash stored on user/session, 7 days, `httpOnly`, `Secure` in prod, `SameSite=Lax`, `Path=/api/v1/auth`).
   - `csrf_token` (random 32-byte hex string, **non-httpOnly** so SPA JS can read it, `SameSite=Lax`, `Path=/`).
2. Every mutating request (`POST`, `PUT`, `PATCH`, `DELETE`) from the SPA sends `X-CSRF-Token: <cookie value>` alongside `credentials: 'include'`.
3. `csrfMiddleware` verifies `req.headers['x-csrf-token'] === req.cookies.csrf_token` using constant-time comparison (exempting only public unauthenticated endpoints like `/auth/login`, `/auth/register`, `/auth/google`, `/auth/accept-invite`, `/auth/forgot-password`, `/auth/reset-password` if no session cookie is present, or always requiring CSRF once a `csrf_token` cookie is issued).
4. Auth routes (`/auth/login`, `/auth/register`, `/auth/google`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/accept-invite`) are rate-limited (e.g., 10 requests / 15 min per IP).

### 3.2 Registration and Invite Onboarding
- **Email/Password:** Anyone may register as an unassigned `TENANT` with email and password (`POST /api/v1/auth/register`). The endpoint never accepts a role or property/unit assignment. A manager can later link a registered tenant by email to an active unit in a property they own (`POST /api/v1/users/link-tenant`). Managers and staff continue to use manager-issued, single-use invites (`POST /api/v1/auth/invites`); invite acceptance sets the invited role/property/unit.
- **Google OAuth:** User clicks "Continue with Google" in the SPA (Google Identity Services). SPA sends the Google `idToken` to `POST /api/v1/auth/google`. API verifies the ID token with Google's public keys, checks `email_verified === true`, and:
  - If an active `User` exists for that email: links `googleId` (if not yet linked) and issues session cookies.
  - Else if a valid, unexpired `Invite` exists for that email: creates the `User` with the invite's `role`, `propertyId`, and `unitId`, marks the invite accepted, and issues session cookies.
  - Otherwise: rejects with `403 FORBIDDEN` (`INVITE_REQUIRED`).

### 3.3 Authorization & Ownership
Every protected endpoint runs `requireAuth` -> `requireRole(...)` -> service-level ownership check:
- `TENANT`: restricted to `unitId === user.unitId` / `createdBy === user.id` / `userId === user.id`.
- `STAFF`: restricted to `propertyId === user.propertyId` and `assignedTo === user.id` for ticket updates/reads.
- `MANAGER`: restricted to `property.managerId === user.id`.

---

## 4. Cloudinary Signed Upload Flow

```text
Tenant SPA                    API (/api/v1)                   Cloudinary
    |                              |                              |
    |-- GET /tickets/upload-sign ->|                              |
    |                              |-- sign(folder, maxBytes,     |
    |                              |        allowedFormats)       |
    |<-- { signature, timestamp,   |                              |
    |      apiKey, cloudName,      |                              |
    |      folder } ---------------|                              |
    |                              |                              |
    |-- POST image (<= 5MB, JPEG/PNG/WebP) ---------------------->|
    |<-- { secure_url, public_id } -------------------------------|
    |                              |                              |
    |-- POST /tickets { ..., photos: [{ url, publicId }] } ------>|
    |                              |-- validate folder prefix &   |
    |                              |   max 3 photos via Zod       |
    |<-- 201 Created --------------|                              |
```

- **Resilience:** Photo upload happens before `POST /tickets`. If `POST /tickets` fails (network or validation error), the SPA retains all form fields and uploaded photo references in component state so the tenant can retry without re-uploading.

---

## 5. Near-Real-Time Sync Strategy (v1) & v1.1 Readiness

### Client (TanStack Query)
- **Polling:** `refetchInterval: 20_000` (20 seconds) on active ticket lists, ticket detail, amenity availability, and dashboard queries, with `refetchIntervalInBackground: false` (pauses automatically when tab is hidden).
- **Tab Focus:** `refetchOnWindowFocus: true` and `refetchOnReconnect: true` enabled globally.
- **Post-Action Sync:** Every mutation (`createTicket`, `assignTicket`, `updateTicketStatus`, `createBooking`, `cancelBooking`) invalidates the relevant query keys immediately in `onSuccess`.

### Server (Domain Events for v1.1 WebSockets)
- Services emit typed events on an in-process `domainEvents` bus after DB commits:
  - `ticket.created`, `ticket.assigned`, `ticket.statusChanged`
  - `booking.created`, `booking.cancelled`
- In v1, these events are logged structurally for observability. In v1.1, a WebSocket gateway can subscribe to `domainEvents` without refactoring services.

---

## 6. UI & Responsiveness Strategy
- The public `/` route renders a static welcome page for unauthenticated visitors. After auth
  hydration, authenticated users see the role-aware dashboard at `/` and `/dashboard`; dashboard
  and other application routes remain behind authentication and role guards. Login preserves a
  valid internal return destination when a visitor opens a protected route directly.
- **Tenant Portal:** Designed for **360px** mobile viewport first (bottom/compact navigation, single-column cards, large tap targets, 3-area structure: Maintenance, Amenities, Dashboard).
- **Manager & Staff Views:** Responsive tablet/desktop layouts (triage table/board, side-by-side schedule & filters).
- **Data States:** Every view implements explicit **Loading** (skeleton), **Empty** (clear CTA), **Error** (retry button), and **Success** states. Status badges always pair color with text/icon labels.
