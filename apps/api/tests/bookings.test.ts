import argon2 from 'argon2';
import { DateTime } from 'luxon';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ROLES } from '@property-ops/shared';
import { createApp } from '../src/app.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/mongoTestEnv.js';

function extractCsrf(setCookies: string[] | undefined): string {
  const line = setCookies?.find((c) => c.startsWith('csrf_token='));
  return line ? decodeURIComponent(line.split(';')[0]!.split('=')[1]!) : '';
}

describe('Amenity booking concurrency, overlap, cancellation, and timezones', () => {
  beforeAll(async () => {
    await startTestMongo();
  }, 60_000);

  beforeEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  async function setupPropertyAndUsers() {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
    });

    const hash = await argon2.hash('Password123!');
    await UserModel.create({
      email: 'mgr@example.com',
      name: 'Manager',
      role: ROLES.MANAGER,
      passwordHash: hash,
    });

    const mgr = request.agent(app);
    const mgrLogin = await mgr
      .post('/api/v1/auth/login')
      .send({ email: 'mgr@example.com', password: 'Password123!' });
    const mgrCsrf = extractCsrf(mgrLogin.headers['set-cookie'] as unknown as string[]);

    const propRes = await mgr
      .post('/api/v1/properties')
      .set('X-CSRF-Token', mgrCsrf)
      .send({ name: 'Lotus Heights', address: '42 Park Ave', timezone: 'Asia/Kolkata' });
    const propId = propRes.body.data.property.id as string;

    const unitRes = await mgr
      .post(`/api/v1/properties/${propId}/units`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ unitNumber: '301' });
    const unitId = unitRes.body.data.unit.id as string;

    const amenityRes = await mgr
      .post(`/api/v1/properties/${propId}/amenities`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        name: 'Tennis Court',
        openTime: '08:00',
        closeTime: '14:00',
        slotDurationMinutes: 60,
        maxSlotsPerBooking: 3,
        advanceBookingDays: 14,
      });
    const amenityId = amenityRes.body.data.amenity.id as string;

    await UserModel.create([
      {
        email: 't1@example.com',
        name: 'Tenant 1',
        role: ROLES.TENANT,
        passwordHash: hash,
        propertyId: propId,
        unitId,
      },
      {
        email: 't2@example.com',
        name: 'Tenant 2',
        role: ROLES.TENANT,
        passwordHash: hash,
        propertyId: propId,
        unitId,
      },
    ]);

    const t1 = request.agent(app);
    const t1Login = await t1
      .post('/api/v1/auth/login')
      .send({ email: 't1@example.com', password: 'Password123!' });
    const t1Csrf = extractCsrf(t1Login.headers['set-cookie'] as unknown as string[]);

    const t2 = request.agent(app);
    const t2Login = await t2
      .post('/api/v1/auth/login')
      .send({ email: 't2@example.com', password: 'Password123!' });
    const t2Csrf = extractCsrf(t2Login.headers['set-cookie'] as unknown as string[]);

    return { amenityId, t1, t1Csrf, t2, t2Csrf };
  }

  it('gives exactly 1 success and 19 409 conflicts for 20 simultaneous requests on one slot', async () => {
    const { amenityId, t1, t1Csrf } = await setupPropertyAndUsers();

    const tomorrow = DateTime.now().setZone('Asia/Kolkata').plus({ days: 2 }).toISODate()!;
    const availRes = await t1.get(`/api/v1/amenities/${amenityId}/availability?date=${tomorrow}`);
    expect(availRes.status).toBe(200);
    const targetSlot = availRes.body.data.slots[0] as { slotStart: string; slotEnd: string };

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        t1.post('/api/v1/bookings').set('X-CSRF-Token', t1Csrf).send({
          amenityId,
          startTime: targetSlot.slotStart,
          endTime: targetSlot.slotEnd,
        }),
      ),
    );

    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);
  });

  it('rejects partly overlapping ranges, releases slots on cancel, and enforces timezone boundaries', async () => {
    const { amenityId, t1, t1Csrf, t2, t2Csrf } = await setupPropertyAndUsers();

    const targetDate = DateTime.now().setZone('Asia/Kolkata').plus({ days: 3 }).toISODate()!;
    const availRes = await t1.get(`/api/v1/amenities/${amenityId}/availability?date=${targetDate}`);
    expect(availRes.body.data.timezone).toBe('Asia/Kolkata');

    // Verify 08:00 IST == 02:30 UTC
    const slots = availRes.body.data.slots as Array<{ slotStart: string; slotEnd: string }>;
    expect(slots[0]!.slotStart).toContain('T02:30:00.000Z');

    // Tenant 1 books [08:00, 10:00) IST (2 slots)
    const b1Res = await t1.post('/api/v1/bookings').set('X-CSRF-Token', t1Csrf).send({
      amenityId,
      startTime: slots[0]!.slotStart,
      endTime: slots[1]!.slotEnd,
    });
    expect(b1Res.status).toBe(201);
    const bookingId = b1Res.body.data.booking.id as string;

    // Tenant 2 tries partly overlapping [09:00, 11:00) IST -> 409
    const overlapRes = await t2.post('/api/v1/bookings').set('X-CSRF-Token', t2Csrf).send({
      amenityId,
      startTime: slots[1]!.slotStart,
      endTime: slots[2]!.slotEnd,
    });
    expect(overlapRes.status).toBe(409);

    // Tenant 1 cancels -> slots released -> Tenant 2 can book [09:00, 11:00) IST
    const cancelRes = await t1
      .patch(`/api/v1/bookings/${bookingId}/cancel`)
      .set('X-CSRF-Token', t1Csrf);
    expect(cancelRes.status).toBe(200);

    const rebookRes = await t2.post('/api/v1/bookings').set('X-CSRF-Token', t2Csrf).send({
      amenityId,
      startTime: slots[1]!.slotStart,
      endTime: slots[2]!.slotEnd,
    });
    expect(rebookRes.status).toBe(201);

    // Day-boundary crossing in property timezone is rejected with 400
    const crossDayStart = DateTime.fromISO(targetDate, { zone: 'Asia/Kolkata' })
      .set({ hour: 23, minute: 30 })
      .toUTC()
      .toISO()!;
    const crossDayEnd = DateTime.fromISO(targetDate, { zone: 'Asia/Kolkata' })
      .plus({ days: 1 })
      .set({ hour: 0, minute: 30 })
      .toUTC()
      .toISO()!;
    const crossDayRes = await t1.post('/api/v1/bookings').set('X-CSRF-Token', t1Csrf).send({
      amenityId,
      startTime: crossDayStart,
      endTime: crossDayEnd,
    });
    expect(crossDayRes.status).toBe(400);
  });
});
