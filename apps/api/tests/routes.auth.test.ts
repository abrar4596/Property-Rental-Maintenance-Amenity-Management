import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('Protected API routes', () => {
  it('requires authentication for protected API route groups', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
    });
    const protectedPaths = [
      '/api/v1/auth/me',
      '/api/v1/auth/invites',
      '/api/v1/users',
      '/api/v1/properties',
      '/api/v1/tickets',
      '/api/v1/properties/000000000000000000000001/amenities',
      '/api/v1/amenities/000000000000000000000001/availability?date=2026-12-11',
      '/api/v1/bookings',
      '/api/v1/dashboard/tenant',
    ];

    for (const path of protectedPaths) {
      const response = await request(app).get(path);
      expect(response.status, path).toBe(401);
      expect(response.body.error.code, path).toBe('UNAUTHORIZED');
    }

    const linkTenantResponse = await request(app)
      .post('/api/v1/users/link-tenant')
      .send({ email: 'tenant@example.com', propertyId: 'property-id', unitId: 'unit-id' });
    expect(linkTenantResponse.status).toBe(401);
    expect(linkTenantResponse.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns a safe unauthorized response when Google rejects a token', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
      verifyGoogleToken: async () => {
        throw new Error('Rejected token: sensitive-token-value');
      },
    });

    const response = await request(app)
      .post('/api/v1/auth/google')
      .send({ idToken: 'invalid-google-token' });

    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe('Invalid or expired Google ID token');
    expect(JSON.stringify(response.body)).not.toContain('invalid-google-token');
  });
});
