import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ROLES } from '@property-ops/shared';
import { createApp } from '../src/app.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { clearTestMongo, startTestMongo, stopTestMongo } from './helpers/mongoTestEnv.js';

function extractCsrfCookie(setCookies: string[] | undefined): string {
  const line = setCookies?.find((c) => c.startsWith('csrf_token='));
  return line ? decodeURIComponent(line.split(';')[0]!.split('=')[1]!) : '';
}

describe('Auth, invites, Google OAuth, CSRF & deactivation', () => {
  beforeAll(async () => {
    await startTestMongo();
  }, 60_000);

  beforeEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  it('supports invite-only onboarding, CSRF enforcement, and rejects uninvited Google users', async () => {
    let googleEmail = 'uninvited@example.com';
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
      verifyGoogleToken: async () => ({
        email: googleEmail,
        emailVerified: true,
        sub: `google-${googleEmail}`,
        name: 'Google User',
      }),
    });

    // Seed manager directly
    const passwordHash = await argon2.hash('ManagerPass123!');
    await UserModel.create({
      email: 'mgr@example.com',
      name: 'Manager One',
      role: ROLES.MANAGER,
      passwordHash,
      isActive: true,
    });

    // 1. Uninvited Google user is rejected with 403 INVITE_REQUIRED
    const uninvitedRes = await request(app).post('/api/v1/auth/google').send({ idToken: 'fake' });
    expect(uninvitedRes.status).toBe(403);
    expect(uninvitedRes.body.error.code).toBe('INVITE_REQUIRED');

    // 2. Manager logs in
    const mgrAgent = request.agent(app);
    const loginRes = await mgrAgent
      .post('/api/v1/auth/login')
      .send({ email: 'mgr@example.com', password: 'ManagerPass123!' });
    expect(loginRes.status).toBe(200);
    const mgrCsrf = extractCsrfCookie(loginRes.headers['set-cookie'] as unknown as string[]);

    // 3. Mutating request without CSRF token is rejected with 403
    const noCsrfRes = await mgrAgent
      .post('/api/v1/properties')
      .send({ name: 'Oakwood', address: '123 Main St', timezone: 'UTC' });
    expect(noCsrfRes.status).toBe(403);

    // 4. Create property & unit with CSRF token
    const propRes = await mgrAgent
      .post('/api/v1/properties')
      .set('X-CSRF-Token', mgrCsrf)
      .send({ name: 'Oakwood', address: '123 Main St', timezone: 'UTC' });
    expect(propRes.status).toBe(201);
    const propertyId = propRes.body.data.property.id as string;

    const unitRes = await mgrAgent
      .post(`/api/v1/properties/${propertyId}/units`)
      .set('X-CSRF-Token', mgrCsrf)
      .send({ unitNumber: '101' });
    expect(unitRes.status).toBe(201);
    const unitId = unitRes.body.data.unit.id as string;

    // 5. Manager invites a tenant
    const inviteRes = await mgrAgent
      .post('/api/v1/auth/invites')
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        email: 'tenant1@example.com',
        role: 'TENANT',
        propertyId,
        unitId,
      });
    expect(inviteRes.status).toBe(201);
    const inviteToken = new URL(inviteRes.body.data.inviteUrl as string).searchParams.get('token')!;

    // 6. Tenant accepts invite
    const tenantAgent = request.agent(app);
    const acceptRes = await tenantAgent
      .post('/api/v1/auth/accept-invite')
      .send({ token: inviteToken, name: 'Tenant One', password: 'TenantPass123!' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.user.role).toBe('TENANT');

    // 7. Invited Google user (STAFF) succeeds and links account
    const staffInviteRes = await mgrAgent
      .post('/api/v1/auth/invites')
      .set('X-CSRF-Token', mgrCsrf)
      .send({
        email: 'staff.google@example.com',
        role: 'STAFF',
        propertyId,
      });
    expect(staffInviteRes.status).toBe(201);

    googleEmail = 'staff.google@example.com';
    const googleRes = await request(app).post('/api/v1/auth/google').send({ idToken: 'valid' });
    expect(googleRes.status).toBe(200);
    expect(googleRes.body.data.user.role).toBe('STAFF');

    // 8. Deactivated tenant cannot access /me or refresh
    const tenantId = acceptRes.body.data.user.id as string;
    const deactivateRes = await mgrAgent
      .patch(`/api/v1/users/${tenantId}/deactivate`)
      .set('X-CSRF-Token', mgrCsrf);
    expect(deactivateRes.status).toBe(200);

    const meAfterDeactivate = await tenantAgent.get('/api/v1/auth/me');
    expect(meAfterDeactivate.status).toBe(401);

    const refreshAfterDeactivate = await tenantAgent
      .post('/api/v1/auth/refresh')
      .set(
        'X-CSRF-Token',
        extractCsrfCookie(acceptRes.headers['set-cookie'] as unknown as string[]),
      );
    expect(refreshAfterDeactivate.status).toBe(401);
  });
});
