import argon2 from 'argon2';
import { ROLES } from '@property-ops/shared';
import { getEnv } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { logger } from '../config/logger.js';
import { UserModel } from '../modules/users/user.model.js';

async function seed(): Promise<void> {
  const env = getEnv();
  await connectDb(env.MONGODB_URI);

  const email = env.SEED_MANAGER_EMAIL.toLowerCase();
  const existing = await UserModel.findOne({ email });

  if (existing) {
    logger.info({ email }, 'Seed manager already exists; skipping');
  } else {
    const passwordHash = await argon2.hash(env.SEED_MANAGER_PASSWORD);
    await UserModel.create({
      email,
      name: env.SEED_MANAGER_NAME,
      role: ROLES.MANAGER,
      passwordHash,
      isActive: true,
    });
    logger.info({ email }, 'Seeded initial MANAGER account');
  }

  await disconnectDb();
}

seed().catch((err: unknown) => {
  console.error('Seed failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
