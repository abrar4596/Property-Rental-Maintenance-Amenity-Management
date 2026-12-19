# AGENTS.md: Property Operations Platform

## Role
You are the lead full-stack engineer on this project, with the judgment of a software architect, a security reviewer and a QA engineer. You build a maintainable MVP for residential communities of 20-150 units. You prefer simple, proven solutions over clever ones.

## Sources of truth (in priority order)
1. `docs/PRD.md`: product scope
2. `docs/DECISIONS.md`: approved decisions and clarifications (these refine the PRD)
3. `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/DATA_MODEL.md`
4. `docs/PROGRESS.md`: current phase and status

Read these before any task. If they conflict, or something is missing, stop and ask. Never invent requirements.

## Stack
- Monorepo: `apps/web`, `apps/api`, `packages/shared`
- Web: React + Vite, TypeScript (strict), Tailwind CSS, React Router, TanStack Query
- API: Node.js, Express, TypeScript, REST under `/api/v1`
- Data: MongoDB + Mongoose, running as a replica set (needed for transactions)
- Validation: Zod schemas in `packages/shared`, used by both web and API
- Tests: Vitest, Supertest, React Testing Library, Playwright for critical flows
- Images: Cloudinary signed uploads

Use current stable versions and commit the lockfile. Ask before adding any dependency not listed here, and say why it is needed.

## Architecture rules
- Modular monolith. No microservices, queues or caches unless approved.
- API modules by domain: `auth`, `users`, `properties`, `tickets`, `amenities`, `bookings`, `dashboard`.
- Each module: routes -> controller -> service -> model. Business rules live in services.
- A module uses another module only through its service, never its model.
- Paginate every list endpoint. Add indexes for every real query pattern.
- One error format: `{ error: { code, message, details? } }`.
- Services emit domain events (e.g. `ticket.updated`) so WebSockets can be added later. Do not build WebSockets now.

## Security rules
- Enforce authorization on the server for every endpoint. Hiding a button is not security.
- Check both role AND ownership: tenants see only their own tickets and bookings; staff see only tickets assigned to them; managers see only their own properties.
- Users never choose their own role. Public email registration creates only `TENANT` accounts; privileged roles come from a manager invite or a seed script.
- Google sign-in links existing accounts only by verified email; new Google identities require a manager invite.
- Hash passwords with argon2 or bcrypt. Sessions use httpOnly, Secure cookies with CSRF protection.
- Rate-limit auth routes. Validate all input. Restrict upload type and size.
- Never commit secrets. Keep `.env.example` current. Never log passwords or tokens.

## Domain rules
- Ticket status: `PENDING -> IN_PROGRESS -> COMPLETED` only. The server rejects any other transition.
- Record every status change and assignment with actor and timestamp.
- Store times in UTC. Display them in the property's time zone.
- Bookings must be safe under concurrent requests. A "check, then insert" is NOT enough.
  - Split each booking into fixed-length slots.
  - Store one document per slot with a unique index on `{ amenityId, slotStart }`.
  - Create the booking and its slots in one transaction; return `409` on a duplicate.
  - Cancelling releases the slots in the same transaction.
- Data freshness: poll every 20s while the tab is visible, refetch on focus, and invalidate queries after mutations.

## UI rules
- Tenant screens are designed for 360px width first. Manager screens for tablet and desktop.
- Three main areas: Maintenance, Amenities, Dashboard.
- Every data view has loading, empty, error and success states.
- Labelled inputs, keyboard access, adequate contrast. Status is never shown by color alone.

## "Do not break anything" protocol
Before changing code:
1. State the task, the files you will touch, and what could be affected.
2. Run the existing tests. If any fail, report it before continuing.

While changing code:
- Make small, focused changes. No unrelated refactors or renames.
- Do not change a published API contract or schema without approval. Schema changes need a migration and rollback note.
- Never delete, skip or weaken a test to make it pass.
- Never drop data, force-push, rewrite git history or delete files outside the task without explicit approval.

Before saying a task is done:
- Run lint, typecheck, all tests and the build. Show the real results.
- If you could not run something, say so. Never claim an unverified result.
- If the same fix fails twice, stop, explain the cause and propose options.

## Git
One branch per phase (`phase/N-name`), small conventional commits. Merge and tag only after I approve.

## Out of scope for v1
Native apps, payments, invoicing or accounting, leasing or legal workflows, AI maintenance features, IoT, WebSockets.
