import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

describe('env validation', () => {
  it('fails with a clear message when required variables are missing', () => {
    expect(() => parseEnv({})).toThrowError(/Invalid or missing environment variables/);
    expect(() => parseEnv({})).toThrowError(/CLIENT_URL/);
    expect(() => parseEnv({})).toThrowError(/MONGODB_URI/);
    expect(() => parseEnv({})).toThrowError(/JWT_ACCESS_SECRET/);
  });

  it('parses valid environment variables with defaults', () => {
    const env = parseEnv({
      CLIENT_URL: 'http://localhost:5173',
      MONGODB_URI: 'mongodb://localhost:27017/property_ops?replicaSet=rs0',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
      SEED_MANAGER_EMAIL: '  Manager@Example.com  ',
    });

    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.SEED_MANAGER_EMAIL).toBe('manager@example.com');
    expect(env.SEED_MANAGER_PASSWORD).toBeUndefined();
  });
});
