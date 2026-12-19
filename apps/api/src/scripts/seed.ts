import argon2 from 'argon2';
import { ROLES, type Role } from '@property-ops/shared';
import { getEnv } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { logger } from '../config/logger.js';
import { UserModel } from '../modules/users/user.model.js';

interface SeedAccount {
  email: string;
  name: string;
  role: Role;
  password: string;
}

async function seedAccount(account: SeedAccount): Promise<void> {
  const email = account.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email });
  if (existing) {
    logger.info({ email, role: account.role }, 'Seed account already exists; skipping');
    return;
  }
  const passwordHash = await argon2.hash(account.password);
  await UserModel.create({
    email,
    name: account.name,
    role: account.role,
    passwordHash,
    isActive: true,
  });
  logger.info({ email, role: account.role }, 'Seeded dev account');
}

async function seed(): Promise<void> {
  const env = getEnv();

  if (!env.SEED_MANAGER_PASSWORD) {
    throw new Error('Set SEED_MANAGER_PASSWORD in the repo-root .env before running pnpm seed.');
  }

  await connectDb(env.MONGODB_URI);

  await seedAccount({
    email: env.SEED_MANAGER_EMAIL,
    name: env.SEED_MANAGER_NAME,
    role: ROLES.MANAGER,
    password: env.SEED_MANAGER_PASSWORD,
  });

  if (env.SEED_STAFF_EMAIL && env.SEED_STAFF_PASSWORD) {
    await seedAccount({
      email: env.SEED_STAFF_EMAIL,
      name: env.SEED_STAFF_NAME,
      role: ROLES.STAFF,
      password: env.SEED_STAFF_PASSWORD,
    });
  }

  if (env.SEED_TENANT_EMAIL && env.SEED_TENANT_PASSWORD) {
    await seedAccount({
      email: env.SEED_TENANT_EMAIL,
      name: env.SEED_TENANT_NAME,
      role: ROLES.TENANT,
      password: env.SEED_TENANT_PASSWORD,
    });
  }

  await disconnectDb();
}

seed().catch((err: unknown) => {
  console.error('Seed failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
