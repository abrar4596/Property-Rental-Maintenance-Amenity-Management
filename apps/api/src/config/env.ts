import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load root .env when running inside apps/api workspace, then local .env if present
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CLIENT_URL: z.string().url('CLIENT_URL must be a valid URL'),
  MONGODB_URI: z
    .string()
    .min(1, 'MONGODB_URI is required')
    .refine(
      (value) => /^mongodb(\+srv)?:\/\//.test(value),
      'MONGODB_URI must start with mongodb:// or mongodb+srv://',
    ),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  SEED_MANAGER_EMAIL: z.string().trim().email().toLowerCase().optional().default('manager@example.com'),
  SEED_MANAGER_PASSWORD: z.string().min(8).optional(),
  SEED_MANAGER_NAME: z.string().min(2).optional().default('Community Manager'),
  SEED_STAFF_EMAIL: z.string().trim().email().toLowerCase().optional(),
  SEED_STAFF_PASSWORD: z.string().min(8).optional(),
  SEED_STAFF_NAME: z.string().min(2).optional().default('Maintenance Staff'),
  SEED_TENANT_EMAIL: z.string().trim().email().toLowerCase().optional(),
  SEED_TENANT_PASSWORD: z.string().min(8).optional(),
  SEED_TENANT_NAME: z.string().min(2).optional().default('Test Tenant'),
  ERROR_WEBHOOK_URL: z.string().url().optional().or(z.literal('')).default(''),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `Invalid or missing environment variables:\n${issues}\n` +
        'Copy .env.example to .env at the repo root and fill in the values.',
    );
  }
  return result.data;
}

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}
