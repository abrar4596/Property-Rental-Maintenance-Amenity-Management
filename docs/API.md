# REST API Contract (`docs/API.md`)

Base path: `/api/v1`

## 1. Conventions

### Response Shapes
- **Single resource / action:** `{ data: T }`
- **Paginated list:**
  ```json
  {
    "data": [ ... ],
    "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
  }
  ```
- **Error (all endpoints):**
  ```json
  {
    "error": {
      "code": "CONFLICT",
      "message": "Human-readable explanation",
      "details": {}
    }
  }
  ```

### Standard Error Codes
| HTTP Status | `error.code` | When |
|---|---|---|
| `400` | `VALIDATION_ERROR` | Zod schema validation failure |
| `401` | `UNAUTHORIZED` | Missing/expired/invalid session cookie |
| `403` | `FORBIDDEN` | Role/ownership check failed, CSRF mismatch, or uninvited Google sign-in (`INVITE_REQUIRED`) |
| `404` | `NOT_FOUND` | Resource does not exist or is outside caller's scope |
| `409` | `CONFLICT` | Duplicate slot booking, duplicate email/unit, invalid ticket status transition (`INVALID_TRANSITION`) |
| `429` | `RATE_LIMITED` | Too many requests on auth routes |
| `500` | `INTERNAL_ERROR` | Unhandled server error |

### Pagination Query Params
All `GET` list endpoints accept `?page=1&limit=20` (`page >= 1`, `1 <= limit <= 100`).

---

## 2. Health
- `GET /health` — Public. Returns `{ data: { status: "ok", db: "connected" } }` (or `503` if DB is down).

---

## 3. Auth (`auth` module)

| Method & Path | Roles | Request Body / Query | Response (`200`/`201`) |
|---|---|---|---|
| `POST /auth/login` | Public (rate-limited) | `{ email, password }` | `{ data: { user } }` + sets cookies |
| `POST /auth/register` | Public (rate-limited) | `{ email, password, confirmPassword, token? }` | `201` `{ data: { user } }` + sets cookies; without `token`, creates an unassigned `TENANT`; with `token`, accepts the matching valid invite |
| `POST /auth/google` | Public (rate-limited) | `{ idToken }` | `{ data: { user } }` + sets cookies (`403` if uninvited) |
| `POST /auth/refresh` | Cookie | *(refresh_token cookie)* | `{ data: { user } }` + rotates cookies |
| `POST /auth/logout` | Authenticated | — | `{ data: { ok: true } }` + clears cookies |
| `GET /auth/me` | Authenticated | — | `{ data: { user } }` |
| `POST /auth/forgot-password` | Public (rate-limited) | `{ email }` | `{ data: { ok: true } }` (always 200 to prevent enumeration) |
| `POST /auth/reset-password` | Public (rate-limited) | `{ token, newPassword }` | `{ data: { ok: true } }` |
| `GET /auth/invites/verify` | Public | `?token=...` | `{ data: { email, role, propertyName, unitNumber? } }` |
| `POST /auth/accept-invite` | Public (rate-limited) | `{ token, name, password, confirmPassword }` | `{ data: { user } }` + sets cookies |
| `POST /auth/invites` | `MANAGER` | `{ email, role, propertyId?, unitId? }` | `201` `{ data: { invite, inviteUrl } }` (ownership: manager owns `propertyId`) |
| `GET /auth/invites` | `MANAGER` | `?propertyId=...&status=PENDING&page=1&limit=20` | Paginated invites for manager's properties |
| `DELETE /auth/invites/:id` | `MANAGER` | — | `{ data: { ok: true } }` (revokes pending invite) |

---

## 4. Users (`users` module)

| Method & Path | Roles | Request Body / Query | Response / Ownership |
|---|---|---|---|
| `GET /users` | `MANAGER` | `?propertyId=...&role=TENANT\|STAFF&isActive=true&page=1&limit=20` | Paginated users belonging to manager's properties |
| `POST /users/link-tenant` | `MANAGER` | `{ email, propertyId, unitId }` | `{ data: { user } }`; links an active unassigned `TENANT` to a unit in a property the manager owns |
| `PATCH /users/:id/deactivate` | `MANAGER` | — | `{ data: { user } }` (cannot deactivate self; must belong to manager's property) |
| `PATCH /users/:id/reactivate` | `MANAGER` | — | `{ data: { user } }` |
| `PATCH /users/:id/unit` | `MANAGER` | `{ unitId }` | `{ data: { user } }` (reassigns `TENANT` to another unit in same property) |

---

## 5. Properties & Units (`properties` module)

| Method & Path | Roles | Request Body / Query | Response / Ownership |
|---|---|---|---|
| `GET /properties` | `MANAGER`, `STAFF`, `TENANT` | `?page=1&limit=20` | `MANAGER`: owned properties; `STAFF`/`TENANT`: their assigned property |
| `POST /properties` | `MANAGER` | `{ name, address, timezone }` | `201` `{ data: { property } }` |
| `GET /properties/:id` | `MANAGER`, `STAFF`, `TENANT` | — | `{ data: { property } }` (must own or belong to property) |
| `PATCH /properties/:id` | `MANAGER` | `{ name?, address?, timezone?, isActive? }` | `{ data: { property } }` (must own property) |
| `GET /properties/:propertyId/units` | `MANAGER` | `?isActive=true&page=1&limit=50` | Paginated units with `occupied: boolean` |
| `POST /properties/:propertyId/units` | `MANAGER` | `{ unitNumber, floor? }` | `201` `{ data: { unit } }` |
| `PATCH /properties/:propertyId/units/:unitId` | `MANAGER` | `{ unitNumber?, floor?, isActive? }` | `{ data: { unit } }` |

---

## 6. Maintenance Tickets (`tickets` module)

| Method & Path | Roles | Request Body / Query | Response / Ownership |
|---|---|---|---|
| `GET /tickets/upload-signature` | `TENANT`, `MANAGER` | `?propertyId=...` (optional for `TENANT`, uses `user.propertyId`) | `{ data: { signature, timestamp, apiKey, cloudName, folder, maxFileSize, allowedFormats } }` |
| `GET /tickets` | `TENANT`, `STAFF`, `MANAGER` | `?propertyId=...&status=...&category=...&priority=...&assignedTo=...&page=1&limit=20` | `TENANT`: own unit/created tickets; `STAFF`: assigned to self; `MANAGER`: owned properties |
| `POST /tickets` | `TENANT`, `MANAGER` | `{ propertyId?, unitId?, title, description, category, priority?, photos?: [{ url, publicId }] }` | `201` `{ data: { ticket } }` (`TENANT` uses own `propertyId`/`unitId`; max 3 photos) |
| `GET /tickets/:id` | `TENANT`, `STAFF`, `MANAGER` | — | `{ data: { ticket } }` (ownership: tenant's unit/createdBy, staff's assignedTo, manager's property) |
| `PATCH /tickets/:id/assign` | `MANAGER` | `{ assignedTo: staffUserId, note? }` | `{ data: { ticket } }` (validates `staffUserId` is active `STAFF` on same `propertyId`) |
| `PATCH /tickets/:id/status` | `STAFF`, `MANAGER` | `{ status: 'IN_PROGRESS' \| 'COMPLETED', note? }` | `{ data: { ticket } }` (`STAFF` only if `assignedTo === user.id`; rejects invalid transitions with `409`) |

---

## 7. Amenities (`amenities` module)

| Method & Path | Roles | Request Body / Query | Response / Ownership |
|---|---|---|---|
| `GET /properties/:propertyId/amenities` | `TENANT`, `STAFF`, `MANAGER` | `?isActive=true&page=1&limit=20` | Paginated amenities for property (caller must own or belong to property) |
| `POST /properties/:propertyId/amenities` | `MANAGER` | `{ name, description?, openTime, closeTime, slotDurationMinutes, maxSlotsPerBooking?, advanceBookingDays? }` | `201` `{ data: { amenity } }` |
| `PATCH /amenities/:id` | `MANAGER` | Partial update of amenity config or `isActive` | `{ data: { amenity } }` |

---

## 8. Amenity Bookings (`bookings` module)

| Method & Path | Roles | Request Body / Query | Response / Ownership |
|---|---|---|---|
| `GET /amenities/:id/availability` | `TENANT`, `MANAGER` | `?date=YYYY-MM-DD` (required, evaluated in property timezone) | `{ data: { date, timezone, slots: [{ slotStart, slotEnd, available: boolean }] } }` |
| `GET /bookings` | `TENANT`, `MANAGER` | `?propertyId=...&amenityId=...&status=...&from=...&to=...&page=1&limit=20` | `TENANT`: own bookings; `MANAGER`: bookings on owned properties |
| `POST /bookings` | `TENANT`, `MANAGER` | `{ amenityId, startTime, endTime }` (ISO UTC) | `201` `{ data: { booking } }` (transactional slot lock; `409 CONFLICT` on overlap) |
| `PATCH /bookings/:id/cancel` | `TENANT`, `MANAGER` | — | `{ data: { booking } }` (`TENANT` only own future `CONFIRMED` bookings; `MANAGER` any future booking on owned property) |

---

## 9. Dashboard (`dashboard` module)

| Method & Path | Roles | Request Body / Query | Response / Ownership |
|---|---|---|---|
| `GET /dashboard/tenant` | `TENANT` | — | `{ data: { openTicketsCount, recentTickets, upcomingBookings } }` |
| `GET /dashboard/manager` | `MANAGER` | `?propertyId=...&from=...&to=...` | `{ data: { ticketsByStatus, completionRate, avgResolutionHours, occupancy: { occupiedUnits, totalUnits, rate }, amenityUsage: [{ amenityId, name, bookingCount }] } }` |
