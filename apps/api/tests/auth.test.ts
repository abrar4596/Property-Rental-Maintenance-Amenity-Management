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

  it('supports invite onboarding, CSRF enforcement, and rejects uninvited Google users', async () => {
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

    const invalidLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'mgr@example.com', password: 'WrongPassword123!' });
    expect(invalidLoginRes.status).toBe(401);
    expect(invalidLoginRes.body.error.message).toBe('Invalid email or password');

    const incompleteLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'mgr@example.com' });
    expect(incompleteLoginRes.status).toBe(400);
    expect(incompleteLoginRes.body.error.code).toBe('VALIDATION_ERROR');

    // 1. Uninvited Google user is rejected with 403 INVITE_REQUIRED
    const uninvitedRes = await request(app).post('/api/v1/auth/google').send({ idToken: 'fake' });
    expect(uninvitedRes.status).toBe(403);
    expect(uninvitedRes.body.error.code).toBe('INVITE_REQUIRED');

    // 2. Manager logs in
    const mgrAgent = request.agent(app);
    const loginRes = await mgrAgent
      .post('/api/v1/auth/login')
      .send({ email: '  MGR@EXAMPLE.COM  ', password: 'ManagerPass123!' });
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
    const acceptRes = await tenantAgent.post('/api/v1/auth/accept-invite').send({
      token: inviteToken,
      name: 'Tenant One',
      password: 'TenantPass123!',
      confirmPassword: 'TenantPass123!',
    });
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

  it('registers unassigned tenants securely and lets an owning manager link them to a unit', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
    });
    const managerPassword = 'ManagerPass123!';
    await UserModel.create({
      email: 'manager@example.com',
      name: 'Manager One',
      role: ROLES.MANAGER,
      passwordHash: await argon2.hash(managerPassword),
      isActive: true,
    });

    const managerAgent = request.agent(app);
    const managerLogin = await managerAgent
      .post('/api/v1/auth/login')
      .send({ email: 'manager@example.com', password: managerPassword });
    expect(managerLogin.status).toBe(200);
    const managerCsrf = extractCsrfCookie(
      managerLogin.headers['set-cookie'] as unknown as string[],
    );

    const propertyRes = await managerAgent
      .post('/api/v1/properties')
      .set('X-CSRF-Token', managerCsrf)
      .send({ name: 'Oakwood', address: '123 Main St', timezone: 'UTC' });
    expect(propertyRes.status).toBe(201);
    const propertyId = propertyRes.body.data.property.id as string;
    const unitRes = await managerAgent
      .post(`/api/v1/properties/${propertyId}/units`)
      .set('X-CSRF-Token', managerCsrf)
      .send({ unitNumber: '101' });
    expect(unitRes.status).toBe(201);
    const unitId = unitRes.body.data.unit.id as string;

    const staffInviteRes = await managerAgent
      .post('/api/v1/auth/invites')
      .set('X-CSRF-Token', managerCsrf)
      .send({ email: 'staff@example.com', role: ROLES.STAFF, propertyId });
    expect(staffInviteRes.status).toBe(201);
    const staffInviteToken = new URL(staffInviteRes.body.data.inviteUrl as string).searchParams.get(
      'token',
    )!;
    const invalidInvite = await request(app).post('/api/v1/auth/register').send({
      email: 'someone@example.com',
      password: 'TenantPass123!',
      confirmPassword: 'TenantPass123!',
      token: 'invalid-token',
    });
    expect(invalidInvite.status).toBe(400);

    const staffAgent = request.agent(app);
    const invitedRegistration = await staffAgent.post('/api/v1/auth/register').send({
      email: 'staff@example.com',
      password: 'StaffPass123!',
      confirmPassword: 'StaffPass123!',
      token: staffInviteToken,
    });
    expect(invitedRegistration.status).toBe(201);
    expect(invitedRegistration.body.data.user.role).toBe(ROLES.STAFF);
    expect(invitedRegistration.body.data.user.propertyId).toBe(propertyId);

    const tenantAgent = request.agent(app);
    const badConfirmation = await tenantAgent.post('/api/v1/auth/register').send({
      email: 'resident@example.com',
      password: 'TenantPass123!',
      confirmPassword: 'different-password',
    });
    expect(badConfirmation.status).toBe(400);

    const registration = await tenantAgent.post('/api/v1/auth/register').send({
      email: ' Resident@Example.com ',
      password: 'TenantPass123!',
      confirmPassword: 'TenantPass123!',
      role: ROLES.MANAGER,
      propertyId,
      unitId,
    });
    expect(registration.status).toBe(201);
    expect(registration.body.data.user.role).toBe(ROLES.TENANT);
    expect(registration.body.data.user.propertyId).toBeUndefined();
    expect(registration.headers['set-cookie']).toBeDefined();

    const storedUser = await UserModel.findOne({ email: 'resident@example.com' }).select(
      '+passwordHash',
    );
    expect(storedUser?.passwordHash).toBeDefined();
    expect(storedUser?.passwordHash).not.toBe('TenantPass123!');
    expect(await argon2.verify(storedUser!.passwordHash!, 'TenantPass123!')).toBe(true);

    const meBeforeLink = await tenantAgent.get('/api/v1/auth/me');
    expect(meBeforeLink.status).toBe(200);
    expect(meBeforeLink.body.data.user.propertyId).toBeUndefined();

    const duplicateRegistration = await request(app).post('/api/v1/auth/register').send({
      email: 'resident@example.com',
      password: 'TenantPass123!',
      confirmPassword: 'TenantPass123!',
    });
    expect(duplicateRegistration.status).toBe(409);

    const linkRes = await managerAgent
      .post('/api/v1/users/link-tenant')
      .set('X-CSRF-Token', managerCsrf)
      .send({ email: 'resident@example.com', propertyId, unitId });
    expect(linkRes.status).toBe(200);
    expect(linkRes.body.data.user.propertyId).toBe(propertyId);
    expect(linkRes.body.data.user.unitId).toBe(unitId);

    const meAfterLink = await tenantAgent.get('/api/v1/auth/me');
    expect(meAfterLink.status).toBe(200);
    expect(meAfterLink.body.data.user.propertyId).toBe(propertyId);
    expect(meAfterLink.body.data.user.unitId).toBe(unitId);
  });
});
