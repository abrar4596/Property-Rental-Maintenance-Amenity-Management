import argon2 from 'argon2';
import { DateTime } from 'luxon';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BOOKING_STATUS, ROLES, TICKET_CATEGORY, TICKET_STATUS } from '@property-ops/shared';
import { createApp } from '../src/app.js';
import { AmenityModel } from '../src/modules/amenities/amenity.model.js';
import { AmenityBookingModel } from '../src/modules/bookings/booking.model.js';
import { PropertyModel } from '../src/modules/properties/property.model.js';
import { UnitModel } from '../src/modules/properties/unit.model.js';
import { MaintenanceRequestModel } from '../src/modules/tickets/ticket.model.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/mongoTestEnv.js';

function p95(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return sorted[idx] ?? 0;
}

describe('150-unit load test & index usage verification', () => {
  beforeAll(async () => {
    await startTestMongo();
  }, 60_000);

  beforeEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  it('uses index scans and keeps p95 API latency under 2000ms with 150 units of realistic data', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
    });

    const hash = await argon2.hash('Password123!');
    const manager = await UserModel.create({
      email: 'mgr150@example.com',
      name: 'Manager 150',
      role: ROLES.MANAGER,
      passwordHash: hash,
    });

    const property = await PropertyModel.create({
      name: 'Grand Horizon 150',
      address: '150 Horizon Blvd',
      timezone: 'America/New_York',
      managerId: manager._id,
    });

    const units = await UnitModel.insertMany(
      Array.from({ length: 150 }, (_, i) => ({
        propertyId: property._id,
        unitNumber: `U-${String(i + 1).padStart(3, '0')}`,
        floor: String(Math.floor(i / 15) + 1),
      })),
    );

    const tenants = await UserModel.insertMany(
      units.map((u, i) => ({
        email: `tenant${i + 1}@example.com`,
        name: `Tenant ${i + 1}`,
        role: ROLES.TENANT,
        passwordHash: hash,
        propertyId: property._id,
        unitId: u._id,
      })),
    );

    const staff = await UserModel.insertMany(
      Array.from({ length: 5 }, (_, i) => ({
        email: `staff${i + 1}@example.com`,
        name: `Staff ${i + 1}`,
        role: ROLES.STAFF,
        passwordHash: hash,
        propertyId: property._id,
      })),
    );

    const baseCreated = new Date('2026-11-01T00:00:00.000Z');
    await MaintenanceRequestModel.insertMany(
      Array.from({ length: 300 }, (_, i) => {
        const status =
          i < 100
            ? TICKET_STATUS.PENDING
            : i < 200
              ? TICKET_STATUS.IN_PROGRESS
              : TICKET_STATUS.COMPLETED;
        return {
          propertyId: property._id,
          unitId: units[i % 150]!._id,
          createdBy: tenants[i % 150]!._id,
          assignedTo: status === TICKET_STATUS.PENDING ? undefined : staff[i % 5]!._id,
          title: `Issue #${i + 1}`,
          description: 'Realistic maintenance ticket description for load test.',
          category: TICKET_CATEGORY.GENERAL,
          status,
          createdAt: baseCreated,
          completedAt:
            status === TICKET_STATUS.COMPLETED
              ? new Date(baseCreated.getTime() + 6 * 3600_000)
              : undefined,
        };
      }),
    );

    const amenities = await AmenityModel.insertMany([
      {
        propertyId: property._id,
        name: 'Clubhouse',
        openTime: '08:00',
        closeTime: '22:00',
        slotDurationMinutes: 60,
      },
      {
        propertyId: property._id,
        name: 'Tennis Court',
        openTime: '07:00',
        closeTime: '21:00',
        slotDurationMinutes: 60,
      },
      {
        propertyId: property._id,
        name: 'Fitness Studio',
        openTime: '06:00',
        closeTime: '22:00',
        slotDurationMinutes: 60,
      },
    ]);

    const futureBase = DateTime.now().plus({ days: 2 }).startOf('hour');
    await AmenityBookingModel.insertMany(
      Array.from({ length: 200 }, (_, i) => {
        const start = futureBase.plus({ hours: i });
        return {
          propertyId: property._id,
          amenityId: amenities[i % 3]!._id,
          userId: tenants[i % 150]!._id,
          unitId: units[i % 150]!._id,
          startTime: start.toJSDate(),
          endTime: start.plus({ hours: 1 }).toJSDate(),
          status: BOOKING_STATUS.CONFIRMED,
        };
      }),
    );

    // 1. Verify index usage via explain('executionStats')
    const ticketExplain = await MaintenanceRequestModel.find({
      propertyId: property._id,
      status: TICKET_STATUS.PENDING,
    })
      .sort({ createdAt: -1 })
      .explain('executionStats');
    expect(JSON.stringify(ticketExplain)).toContain('IXSCAN');

    const unitExplain = await UnitModel.find({
      propertyId: property._id,
      isActive: true,
    }).explain('executionStats');
    expect(JSON.stringify(unitExplain)).toContain('IXSCAN');

    // 2. Measure p95 latency under 50 concurrent read requests
    const mgrAgent = request.agent(app);
    await mgrAgent
      .post('/api/v1/auth/login')
      .send({ email: 'mgr150@example.com', password: 'Password123!' });

    const propId = property._id.toString();
    const amenityId = amenities[0]!._id.toString();
    const dateStr = DateTime.now().setZone('America/New_York').plus({ days: 2 }).toISODate()!;

    const paths = [
      `/api/v1/tickets?propertyId=${propId}&status=PENDING&page=1&limit=20`,
      `/api/v1/dashboard/manager?propertyId=${propId}`,
      `/api/v1/amenities/${amenityId}/availability?date=${dateStr}`,
      `/api/v1/bookings?propertyId=${propId}&page=1&limit=20`,
      `/api/v1/properties/${propId}/units?page=1&limit=50`,
    ];

    const durations: number[] = [];
    await Promise.all(
      Array.from({ length: 50 }, async (_, idx) => {
        const path = paths[idx % paths.length]!;
        const start = performance.now();
        const res = await mgrAgent.get(path);
        const elapsed = performance.now() - start;
        expect(res.status).toBe(200);
        durations.push(elapsed);
      }),
    );

    const p95Ms = p95(durations);
    expect(p95Ms).toBeLessThan(2000);
  }, 30_000);
});
