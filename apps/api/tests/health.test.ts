import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

describe('GET /api/v1/health & error handling', () => {
  it('returns 200 when database is connected', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
    });

    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: { status: 'ok', db: 'connected' },
    });
  });

  it('returns 503 in standard error format when database is disconnected', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'disconnected',
    });

    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(503);
    expect(res.body.error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Database is not connected',
    });
  });

  it('returns 404 in standard error format for unknown routes', async () => {
    const app = createApp({
      clientUrl: 'http://localhost:5173',
      checkDbState: () => 'connected',
    });

    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
