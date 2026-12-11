import argon2 from 'argon2';
import { DateTime } from 'luxon';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BOOKING_STATUS, ROLES, TICKET_CATEGORY, TICKET_STATUS } from '@property-ops/shared';
import { createApp } from '../src/app.js';
import { AmenityBookingModel } from '../src/modules/bookings/booking.model.js';
import { MaintenanceRequestModel } from '../src/modules/tickets/ticket.model.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/mongoTestEnv.js';

function extractCsrf(setCookies: string[] | undefined): string {
  const line = setCookies?.find((c) => c.startsWith('csrf_token='));
  return line ? decodeURIComponent(line.split(';')[0]!.split('=')[1]!) : '';
}

describe('Dashboards: exact KPIs, filters, and empty properties', () => {
  beforeAll(async () => {
    await startTestMongo();
  }, 60_000);

  beforeEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  it('returns exact zero metrics for an empty property and exact figures for seeded data', async () => {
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

    // Empty property
    const emptyPropRes = await mgr
      .post('/api/v1/properties')
      .set('X-CSRF-Token', mgrCsrf)
      .send({ name: 'Empty Manor', address: '1 Empty Rd', timezone: 'UTC' });
    const emptyPropId = emptyPropRes.body.data.property.id as string;

    const emptyDash = await mgr.get(`/api/v1/dashboard/manager?propertyId=${emptyPropId}`);
    expect(emptyDash.status).toBe(200);
    expect(emptyDash.body.data).toEqual({
      ticketsByStatus: { PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0 },
      completionRate: 0,
      avgResolutionHours: 0,
      occupancy: { occupiedUnits: 0, totalUnits: 0, rate: 0 },
      amenityUsage: [],
    });

    // Seeded property with 2 units (1 occupied), 3 tickets, 1 amenity
    const propRes = await mgr
      .post('/api/v1/properties')
      .set('X-CSRF-Token', mgrCsrf)
      .send({ name: 'Cedar Grove', address: '10 Cedar St', timezone: 'UTC' });
    const propId = propRes.body.data.property.id as string;

    const u1Res = await mgr
      .post(`/api/v1/properties/${propId}/units`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ unitNumber: '1A' });
    const u1Id = u1Res.body.data.unit.id as string;

    await mgr
      .post(`/api/v1/properties/${propId}/units`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ unitNumber: '1B' });

    const tenant = await UserModel.create({
      email: 't1@example.com',
      name: 'Tenant 1',
      role: ROLES.TENANT,
      passwordHash: hash,
      propertyId: propId,
      unitId: u1Id,
    });

    const amenityRes = await mgr
      .post(`/api/v1/properties/${propId}/amenities`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        name: 'Gym',
        openTime: '06:00',
        closeTime: '22:00',
        slotDurationMinutes: 60,
      });
    const amenityId = amenityRes.body.data.amenity.id as string;

    const createdAt = new Date('2026-12-01T00:00:00.000Z');
    const completedAt = new Date('2026-12-01T12:00:00.000Z'); // exact 12 hours

    await MaintenanceRequestModel.create([
      {
        propertyId: propId,
        unitId: u1Id,
        createdBy: tenant._id,
        title: 'Ticket 1',
        description: 'Pending issue',
        category: TICKET_CATEGORY.GENERAL,
        status: TICKET_STATUS.PENDING,
        createdAt,
      },
      {
        propertyId: propId,
        unitId: u1Id,
        createdBy: tenant._id,
        title: 'Ticket 2',
        description: 'In progress issue',
        category: TICKET_CATEGORY.PLUMBING,
        status: TICKET_STATUS.IN_PROGRESS,
        createdAt,
      },
      {
        propertyId: propId,
        unitId: u1Id,
        createdBy: tenant._id,
        title: 'Ticket 3',
        description: 'Completed issue',
        category: TICKET_CATEGORY.ELECTRICAL,
        status: TICKET_STATUS.COMPLETED,
        createdAt,
        completedAt,
      },
    ]);

    const future1 = DateTime.now().plus({ days: 2 }).startOf('hour').toJSDate();
    const future2 = DateTime.now().plus({ days: 3 }).startOf('hour').toJSDate();

    await AmenityBookingModel.create([
      {
        propertyId: propId,
        amenityId,
        userId: tenant._id,
        unitId: u1Id,
        startTime: future1,
        endTime: new Date(future1.getTime() + 3600_000),
        status: BOOKING_STATUS.CONFIRMED,
      },
      {
        propertyId: propId,
        amenityId,
        userId: tenant._id,
        unitId: u1Id,
        startTime: future2,
        endTime: new Date(future2.getTime() + 3600_000),
        status: BOOKING_STATUS.CONFIRMED,
      },
      {
        propertyId: propId,
        amenityId,
        userId: tenant._id,
        unitId: u1Id,
        startTime: new Date(future2.getTime() + 7200_000),
        endTime: new Date(future2.getTime() + 10800_000),
        status: BOOKING_STATUS.CANCELLED,
      },
    ]);

    const seededDash = await mgr.get(`/api/v1/dashboard/manager?propertyId=${propId}`);
    expect(seededDash.status).toBe(200);
    expect(seededDash.body.data).toEqual({
      ticketsByStatus: { PENDING: 1, IN_PROGRESS: 1, COMPLETED: 1 },
      completionRate: 0.3333,
      avgResolutionHours: 12,
      occupancy: { occupiedUnits: 1, totalUnits: 2, rate: 0.5 },
      amenityUsage: [{ amenityId, name: 'Gym', bookingCount: 2 }],
    });

    // Tenant home + RBAC check
    const tAgent = request.agent(app);
    await tAgent
      .post('/api/v1/auth/login')
      .send({ email: 't1@example.com', password: 'Password123!' });

    const tenantDash = await tAgent.get('/api/v1/dashboard/tenant');
    expect(tenantDash.status).toBe(200);
    expect(tenantDash.body.data.openTicketsCount).toBe(2);
    expect(tenantDash.body.data.recentTickets).toHaveLength(3);
    expect(tenantDash.body.data.upcomingBookings).toHaveLength(2);

    expect((await tAgent.get('/api/v1/dashboard/manager')).status).toBe(403);
    expect((await mgr.get('/api/v1/dashboard/tenant')).status).toBe(403);
  });
});
