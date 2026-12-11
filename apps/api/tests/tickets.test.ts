import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ROLES, TICKET_CATEGORY, TICKET_PRIORITY, TICKET_STATUS } from '@property-ops/shared';
import { createApp } from '../src/app.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/mongoTestEnv.js';

function extractCsrf(setCookies: string[] | undefined): string {
  const line = setCookies?.find((c) => c.startsWith('csrf_token='));
  return line ? decodeURIComponent(line.split(';')[0]!.split('=')[1]!) : '';
}

describe('Maintenance tickets lifecycle, transitions, and isolation', () => {
  beforeAll(async () => {
    await startTestMongo();
  }, 60_000);

  beforeEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  it('runs tenant -> manager -> staff flow, rejects invalid transitions, and isolates units', async () => {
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
      .send({ name: 'Maple Court', address: '10 Maple Rd', timezone: 'UTC' });
    const propId = propRes.body.data.property.id as string;

    const u1Res = await mgr
      .post(`/api/v1/properties/${propId}/units`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ unitNumber: '101' });
    const u1Id = u1Res.body.data.unit.id as string;

    const u2Res = await mgr
      .post(`/api/v1/properties/${propId}/units`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ unitNumber: '102' });
    const u2Id = u2Res.body.data.unit.id as string;

    const [, , staff] = await UserModel.create([
      {
        email: 't1@example.com',
        name: 'Tenant 1',
        role: ROLES.TENANT,
        passwordHash: hash,
        propertyId: propId,
        unitId: u1Id,
      },
      {
        email: 't2@example.com',
        name: 'Tenant 2',
        role: ROLES.TENANT,
        passwordHash: hash,
        propertyId: propId,
        unitId: u2Id,
      },
      {
        email: 'staff@example.com',
        name: 'Tech 1',
        role: ROLES.STAFF,
        passwordHash: hash,
        propertyId: propId,
      },
    ]);

    const t1 = request.agent(app);
    const t1Login = await t1
      .post('/api/v1/auth/login')
      .send({ email: 't1@example.com', password: 'Password123!' });
    const t1Csrf = extractCsrf(t1Login.headers['set-cookie'] as unknown as string[]);

    const t2 = request.agent(app);
    await t2.post('/api/v1/auth/login').send({ email: 't2@example.com', password: 'Password123!' });

    const staffAgent = request.agent(app);
    const staffLogin = await staffAgent
      .post('/api/v1/auth/login')
      .send({ email: 'staff@example.com', password: 'Password123!' });
    const staffCsrf = extractCsrf(staffLogin.headers['set-cookie'] as unknown as string[]);

    // 1. Tenant 1 creates a ticket
    const createRes = await t1
      .post('/api/v1/tickets')
      .set('X-CSRF-Token', t1Csrf)
      .send({
        title: 'Leaking pipe under sink',
        description: 'Water dripping steadily onto cabinet floor.',
        category: TICKET_CATEGORY.PLUMBING,
        priority: TICKET_PRIORITY.HIGH,
        photos: [
          {
            url: 'https://res.cloudinary.com/demo/image/upload/v1/pipe.jpg',
            publicId: `tickets/${propId}/pipe1`,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    const ticketId = createRes.body.data.ticket.id as string;
    expect(createRes.body.data.ticket.status).toBe(TICKET_STATUS.PENDING);

    // 2. Tenant 2 cannot read Tenant 1's ticket
    expect((await t2.get(`/api/v1/tickets/${ticketId}`)).status).toBe(403);

    // 3. Invalid transition PENDING -> COMPLETED is rejected with 409
    const invalidRes = await mgr
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ status: TICKET_STATUS.COMPLETED });
    expect(invalidRes.status).toBe(409);
    expect(invalidRes.body.error.code).toBe('INVALID_TRANSITION');

    // 4. Manager assigns ticket to staff
    const assignRes = await mgr
      .patch(`/api/v1/tickets/${ticketId}/assign`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ assignedTo: staff!._id.toString(), note: 'Please check today' });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.ticket.assignedTo).toBe(staff!._id.toString());

    // 5. Staff sees ticket in queue and moves PENDING -> IN_PROGRESS -> COMPLETED
    const queueRes = await staffAgent.get('/api/v1/tickets');
    expect(queueRes.status).toBe(200);
    expect(queueRes.body.data).toHaveLength(1);

    const startRes = await staffAgent
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ status: TICKET_STATUS.IN_PROGRESS });
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.ticket.status).toBe(TICKET_STATUS.IN_PROGRESS);

    const completeRes = await staffAgent
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set('X-CSRF-Token', staffCsrf)
      .send({ status: TICKET_STATUS.COMPLETED, note: 'Replaced washer' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.ticket.status).toBe(TICKET_STATUS.COMPLETED);
    expect(completeRes.body.data.ticket.history).toHaveLength(4);

    // 6. Reopening COMPLETED -> IN_PROGRESS is rejected with 409
    const reopenRes = await mgr
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ status: TICKET_STATUS.IN_PROGRESS });
    expect(reopenRes.status).toBe(409);
  });
});
