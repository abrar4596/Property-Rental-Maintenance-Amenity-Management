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

describe('Role & property ownership enforcement', () => {
  beforeAll(async () => {
    await startTestMongo();
  }, 60_000);

  beforeEach(async () => {
    await clearTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  it('enforces cross-property isolation for managers and role restrictions for tenants/staff', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
    });

    const hash = await argon2.hash('Password123!');
    await UserModel.create([
      { email: 'm1@example.com', name: 'Manager 1', role: ROLES.MANAGER, passwordHash: hash },
      { email: 'm2@example.com', name: 'Manager 2', role: ROLES.MANAGER, passwordHash: hash },
    ]);

    const m1 = request.agent(app);
    const m1Login = await m1
      .post('/api/v1/auth/login')
      .send({ email: 'm1@example.com', password: 'Password123!' });
    const m1Csrf = extractCsrfCookie(m1Login.headers['set-cookie'] as unknown as string[]);

    const m2 = request.agent(app);
    const m2Login = await m2
      .post('/api/v1/auth/login')
      .send({ email: 'm2@example.com', password: 'Password123!' });
    const m2Csrf = extractCsrfCookie(m2Login.headers['set-cookie'] as unknown as string[]);

    // M1 creates Property A + Unit 1
    const propARes = await m1
      .post('/api/v1/properties')
      .set('X-CSRF-Token', m1Csrf)
      .send({ name: 'Prop A', address: '100 Alpha St', timezone: 'UTC' });
    const propAId = propARes.body.data.property.id as string;

    const unit1Res = await m1
      .post(`/api/v1/properties/${propAId}/units`)
      .set('X-CSRF-Token', m1Csrf)
      .send({ unitNumber: 'A1' });
    const unit1Id = unit1Res.body.data.unit.id as string;

    // M2 cannot read, update, or add units to M1's property
    expect((await m2.get(`/api/v1/properties/${propAId}`)).status).toBe(403);
    expect(
      (
        await m2
          .patch(`/api/v1/properties/${propAId}`)
          .set('X-CSRF-Token', m2Csrf)
          .send({ name: 'Hijacked' })
      ).status,
    ).toBe(403);
    expect(
      (
        await m2
          .post(`/api/v1/properties/${propAId}/units`)
          .set('X-CSRF-Token', m2Csrf)
          .send({ unitNumber: 'B1' })
      ).status,
    ).toBe(403);

    // Tenant in Prop A can read Prop A, but cannot create properties/units or list users
    await UserModel.create({
      email: 't1@example.com',
      name: 'Tenant 1',
      role: ROLES.TENANT,
      passwordHash: hash,
      propertyId: propAId,
      unitId: unit1Id,
    });

    const t1 = request.agent(app);
    const t1Login = await t1
      .post('/api/v1/auth/login')
      .send({ email: 't1@example.com', password: 'Password123!' });
    const t1Csrf = extractCsrfCookie(t1Login.headers['set-cookie'] as unknown as string[]);

    expect((await t1.get(`/api/v1/properties/${propAId}`)).status).toBe(200);
    expect(
      (
        await t1
          .post('/api/v1/properties')
          .set('X-CSRF-Token', t1Csrf)
          .send({ name: 'Tenant Prop', address: '999 Hack St', timezone: 'UTC' })
      ).status,
    ).toBe(403);
    expect((await t1.get('/api/v1/users')).status).toBe(403);
  });
});
