# Data Model (`docs/DATA_MODEL.md`)

All collections live in MongoDB (run as a **replica set** to support multi-document transactions for `AmenityBookings` + `BookingSlots`). All timestamps are stored in **UTC** (`Date`).

---

## 1. `Users`

Represents Tenants, Maintenance Staff, and Property Managers/Owners.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | Primary key |
| `email` | `string` | Yes | Lowercase, trimmed |
| `name` | `string` | Yes | 2–100 chars |
| `role` | `enum` | Yes | `'TENANT' \| 'STAFF' \| 'MANAGER'` |
| `passwordHash` | `string` | No | Argon2 hash (null if Google-only until password set) |
| `googleId` | `string` | No | Google `sub` claim |
| `propertyId` | `ObjectId` | Conditional | Set for linked `TENANT` and `STAFF`; absent for a self-registered unassigned tenant and `MANAGER` (who owns properties via `Properties.managerId`) |
| `unitId` | `ObjectId` | Conditional | Set for a linked `TENANT`; absent for an unassigned tenant, `STAFF`, and `MANAGER` |
| `isActive` | `boolean` | Yes | Default `true` |
| `refreshTokenHash` | `string` | No | SHA-256 of active refresh token (for revocation) |
| `createdAt` | `Date` | Yes | Mongoose timestamps |
| `updatedAt` | `Date` | Yes | Mongoose timestamps |

**Indexes:**
- `{ email: 1 }` — `unique: true`
- `{ googleId: 1 }` — `unique: true, partialFilterExpression: { googleId: { $type: 'string' } }`
- `{ propertyId: 1, role: 1, isActive: 1 }` — list staff/tenants per property
- `{ unitId: 1, isActive: 1 }` — occupancy & unit tenant lookup

---

## 2. `Invites`

Single-use, time-limited invitations created by a `MANAGER`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | Primary key |
| `email` | `string` | Yes | Lowercase, trimmed |
| `role` | `enum` | Yes | `'TENANT' \| 'STAFF' \| 'MANAGER'` |
| `propertyId` | `ObjectId` | Conditional | Required for `TENANT` and `STAFF` |
| `unitId` | `ObjectId` | Conditional | Required for `TENANT` |
| `tokenHash` | `string` | Yes | SHA-256 of random 32-byte invite token |
| `status` | `enum` | Yes | `'PENDING' \| 'ACCEPTED' \| 'REVOKED'` (default `'PENDING'`) |
| `invitedBy` | `ObjectId` | Yes | Ref `Users` (`MANAGER`) |
| `expiresAt` | `Date` | Yes | `createdAt + 7 days` |
| `acceptedAt` | `Date` | No | Set when accepted |
| `createdAt` | `Date` | Yes | |
| `updatedAt` | `Date` | Yes | |

**Indexes:**
- `{ tokenHash: 1 }` — `unique: true`
- `{ email: 1, status: 1 }` — check pending invite on Google OAuth & prevent duplicate pending invites
- `{ propertyId: 1, status: 1, createdAt: -1 }` — manager invite list

---

## 3. `PasswordResetTokens`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | |
| `userId` | `ObjectId` | Yes | Ref `Users` |
| `tokenHash` | `string` | Yes | SHA-256 of random 32-byte token |
| `expiresAt` | `Date` | Yes | `createdAt + 1 hour` |
| `usedAt` | `Date` | No | Set on use |
| `createdAt` | `Date` | Yes | |

**Indexes:**
- `{ tokenHash: 1 }` — `unique: true`
- `{ expiresAt: 1 }` — TTL index (`expireAfterSeconds: 0`)

---

## 4. `Properties`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | |
| `name` | `string` | Yes | 2–120 chars |
| `address` | `string` | Yes | 5–300 chars |
| `timezone` | `string` | Yes | IANA time zone (e.g., `'America/New_York'`, `'Asia/Kolkata'`, default `'UTC'`) |
| `managerId` | `ObjectId` | Yes | Ref `Users` (`MANAGER`) |
| `isActive` | `boolean` | Yes | Default `true` |
| `createdAt` | `Date` | Yes | |
| `updatedAt` | `Date` | Yes | |

**Indexes:**
- `{ managerId: 1, isActive: 1, createdAt: -1 }` — manager's properties list

---

## 5. `Units`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | |
| `propertyId` | `ObjectId` | Yes | Ref `Properties` |
| `unitNumber` | `string` | Yes | e.g. `'A-101'`, trimmed |
| `floor` | `string` | No | Optional label |
| `isActive` | `boolean` | Yes | Default `true` |
| `createdAt` | `Date` | Yes | |
| `updatedAt` | `Date` | Yes | |

**Indexes:**
- `{ propertyId: 1, unitNumber: 1 }` — `unique: true`
- `{ propertyId: 1, isActive: 1 }` — unit listing & total unit count

---

## 6. `MaintenanceRequests` & Embedded `TicketHistory`

### `MaintenanceRequests`
| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | |
| `propertyId` | `ObjectId` | Yes | Ref `Properties` |
| `unitId` | `ObjectId` | Yes | Ref `Units` |
| `createdBy` | `ObjectId` | Yes | Ref `Users` (`TENANT` or `MANAGER`) |
| `assignedTo` | `ObjectId` | No | Ref `Users` (`STAFF`) |
| `title` | `string` | Yes | 3–120 chars |
| `description` | `string` | Yes | 5–2000 chars |
| `category` | `enum` | Yes | `'PLUMBING' \| 'ELECTRICAL' \| 'APPLIANCE' \| 'HVAC' \| 'GENERAL'` |
| `priority` | `enum` | Yes | `'LOW' \| 'MEDIUM' \| 'HIGH' \| 'URGENT'` (default `'MEDIUM'`) |
| `status` | `enum` | Yes | `'PENDING' \| 'IN_PROGRESS' \| 'COMPLETED'` (default `'PENDING'`) |
| `photos` | `Photo[]` | Yes | Max 3 items: `{ url: string, publicId: string }` |
| `history` | `TicketHistoryEntry[]` | Yes | Append-only audit log |
| `startedAt` | `Date` | No | Set on transition to `IN_PROGRESS` |
| `completedAt` | `Date` | No | Set on transition to `COMPLETED` |
| `createdAt` | `Date` | Yes | |
| `updatedAt` | `Date` | Yes | |

### `TicketHistoryEntry` (Embedded Subdocument)
| Field | Type | Required | Notes |
|---|---|---|---|
| `action` | `enum` | Yes | `'CREATED' \| 'ASSIGNED' \| 'STATUS_CHANGED'` |
| `fromStatus` | `enum` | No | Previous status |
| `toStatus` | `enum` | No | New status |
| `assignedTo` | `ObjectId` | No | Set when `action === 'ASSIGNED'` |
| `actorId` | `ObjectId` | Yes | Ref `Users` |
| `actorRole` | `enum` | Yes | `'TENANT' \| 'STAFF' \| 'MANAGER'` |
| `note` | `string` | No | Optional note (max 500 chars) |
| `timestamp` | `Date` | Yes | UTC timestamp |

**Indexes:**
- `{ propertyId: 1, status: 1, createdAt: -1 }` — manager triage board & filters
- `{ propertyId: 1, assignedTo: 1, status: 1, createdAt: -1 }` — staff queue
- `{ unitId: 1, createdAt: -1 }` — unit ticket history
- `{ createdBy: 1, createdAt: -1 }` — tenant's own tickets
- `{ propertyId: 1, completedAt: 1 }` — dashboard resolution time & completion metrics

---

## 7. `Amenities`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | |
| `propertyId` | `ObjectId` | Yes | Ref `Properties` |
| `name` | `string` | Yes | 2–100 chars (e.g., `'Clubhouse'`, `'Tennis Court'`) |
| `description` | `string` | No | Max 500 chars |
| `openTime` | `string` | Yes | `'HH:mm'` in property local time (e.g., `'06:00'`) |
| `closeTime` | `string` | Yes | `'HH:mm'` in property local time (`closeTime > openTime`) |
| `slotDurationMinutes` | `number` | Yes | 15–240 (e.g., `30`, `60`) |
| `maxSlotsPerBooking` | `number` | Yes | 1–8 (default `2`) |
| `advanceBookingDays` | `number` | Yes | 1–60 (default `14`) |
| `isActive` | `boolean` | Yes | Default `true` |
| `createdAt` | `Date` | Yes | |
| `updatedAt` | `Date` | Yes | |

**Indexes:**
- `{ propertyId: 1, isActive: 1, name: 1 }` — list active amenities for a property

---

## 8. `AmenityBookings`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | |
| `propertyId` | `ObjectId` | Yes | Ref `Properties` |
| `amenityId` | `ObjectId` | Yes | Ref `Amenities` |
| `userId` | `ObjectId` | Yes | Ref `Users` (booking owner) |
| `unitId` | `ObjectId` | No | Ref `Units` (set if booked by `TENANT`) |
| `startTime` | `Date` | Yes | UTC |
| `endTime` | `Date` | Yes | UTC |
| `status` | `enum` | Yes | `'CONFIRMED' \| 'CANCELLED'` (default `'CONFIRMED'`) |
| `cancelledAt` | `Date` | No | UTC |
| `cancelledBy` | `ObjectId` | No | Ref `Users` |
| `createdAt` | `Date` | Yes | |
| `updatedAt` | `Date` | Yes | |

**Indexes:**
- `{ amenityId: 1, startTime: 1, status: 1 }` — schedule & availability queries
- `{ propertyId: 1, startTime: -1 }` — manager amenity schedule
- `{ userId: 1, startTime: -1 }` — tenant's bookings

---

## 9. `BookingSlots`

Concurrency-lock collection: one document per reserved fixed-length slot. Created and deleted **inside the same MongoDB transaction** as `AmenityBookings`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | `ObjectId` | Yes | |
| `amenityId` | `ObjectId` | Yes | Ref `Amenities` |
| `bookingId` | `ObjectId` | Yes | Ref `AmenityBookings` |
| `slotStart` | `Date` | Yes | UTC start of fixed-length slot |
| `slotEnd` | `Date` | Yes | UTC end of fixed-length slot |

**Indexes:**
- `{ amenityId: 1, slotStart: 1 }` — **`unique: true`** (guarantees zero double bookings under concurrent requests; duplicate key error `11000` maps to `409 CONFLICT`)
- `{ bookingId: 1 }` — fast deletion of all slots when a booking is cancelled
