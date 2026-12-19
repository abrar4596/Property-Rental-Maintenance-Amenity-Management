import crypto from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import {
  ERROR_CODES,
  ROLES,
  type AcceptInviteInput,
  type CreateInviteInput,
  type ListInvitesQuery,
  type PaginationMeta,
  type RegisterInput,
  type UserDto,
} from '@property-ops/shared';
import { getEnv } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../../utils/AppError.js';
import { parseObjectId } from '../../utils/objectId.js';
import { buildPaginationMeta } from '../../utils/pagination.js';
import type { AuthUser } from '../../middleware/auth.js';
import * as usersService from '../users/users.service.js';
import * as propertiesService from '../properties/properties.service.js';
import type { UserDocument } from '../users/user.model.js';
import { InviteModel, type InviteDocument } from './invite.model.js';
import { PasswordResetTokenModel } from './passwordReset.model.js';

export interface GoogleUserPayload {
  email: string;
  emailVerified: boolean;
  sub: string;
  name?: string;
}

export type GoogleTokenVerifier = (idToken: string) => Promise<GoogleUserPayload>;

const googleClient = new OAuth2Client();

export const defaultGoogleVerifier: GoogleTokenVerifier = async (idToken: string) => {
  const env = getEnv();
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError(
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE,
      'Google OAuth is not configured on this server',
    );
  }
  let ticket;
  try {
    ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    });
  } catch (error) {
    const providerUnavailable = error instanceof Error && error.name === 'GaxiosError';
    logger.warn(
      {
        failure: providerUnavailable ? 'provider_unavailable' : 'invalid_token',
        errorName: error instanceof Error ? error.name : 'UnknownError',
      },
      'Google ID token verification failed',
    );
    if (providerUnavailable) {
      throw new AppError(
        503,
        ERROR_CODES.SERVICE_UNAVAILABLE,
        'Google sign-in is temporarily unavailable',
      );
    }
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid or expired Google ID token');
  }

  const payload = ticket.getPayload();
  if (!payload || !payload.email) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid Google token');
  }
  return {
    email: payload.email.toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    sub: payload.sub,
    name: payload.name,
  };
};

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function generateRandomToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export interface AuthSessionTokens {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  user: UserDto;
}

async function issueSessionForUser(user: UserDocument): Promise<AuthSessionTokens> {
  const env = getEnv();
  const accessToken = jwt.sign(
    { sub: user._id.toString(), role: user.role },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' },
  );
  const refreshToken = jwt.sign(
    { sub: user._id.toString(), jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    { expiresIn: '7d' },
  );

  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  return {
    accessToken,
    refreshToken,
    csrfToken: generateRandomToken(),
    user: usersService.toUserDto(user),
  };
}

export async function loginWithPassword(
  email: string,
  password: string,
): Promise<AuthSessionTokens> {
  const user = await usersService.findByEmail(email);
  if (!user || !user.passwordHash) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid email or password');
  }
  if (!user.isActive) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Account is deactivated');
  }

  const valid = await argon2.verify(user.passwordHash, password);
  if (!valid) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid email or password');
  }

  return issueSessionForUser(user);
}

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

export async function registerAccount(input: RegisterInput): Promise<AuthSessionTokens> {
  const email = input.email.toLowerCase().trim();
  const invite = input.token
    ? await InviteModel.findOne({
        tokenHash: hashToken(input.token),
        status: 'PENDING',
        expiresAt: { $gt: new Date() },
      })
    : null;

  if (input.token && !invite) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invite is invalid or expired');
  }
  if (invite && invite.email !== email) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Email does not match the invitation');
  }

  if (await usersService.findByEmail(email)) {
    throw new AppError(409, ERROR_CODES.CONFLICT, 'An account with this email already exists');
  }

  const localPart = email.split('@')[0] ?? '';
  const name = localPart.length >= 2 ? localPart : 'Tenant User';
  const passwordHash = await argon2.hash(input.password);
  let user: UserDocument;
  try {
    user = await usersService.createUserFromInvite({
      email,
      name,
      role: invite?.role ?? ROLES.TENANT,
      passwordHash,
      propertyId: invite?.propertyId?.toString(),
      unitId: invite?.unitId?.toString(),
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'An account with this email already exists');
    }
    throw error;
  }

  if (invite) {
    invite.status = 'ACCEPTED';
    invite.acceptedAt = new Date();
    await invite.save();
  }

  return issueSessionForUser(user);
}

export async function loginWithGoogle(
  idToken: string,
  verifyGoogleToken: GoogleTokenVerifier = defaultGoogleVerifier,
): Promise<AuthSessionTokens> {
  let payload: GoogleUserPayload;
  try {
    payload = await verifyGoogleToken(idToken);
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    logger.warn(
      { errorName: error instanceof Error ? error.name : 'UnknownError' },
      'Google ID token verifier failed',
    );
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid or expired Google ID token');
  }

  if (!payload.emailVerified) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Google email must be verified');
  }

  // 1. Look up by googleId first — handles the case where the user's Google email
  //    has changed since they last signed in (Google sub is stable; email is not).
  const byGoogleId = await usersService.findByGoogleId(payload.sub);
  if (byGoogleId) {
    if (!byGoogleId.isActive) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Account is deactivated');
    }
    // Keep email in sync if it changed on the Google account.
    if (byGoogleId.email !== payload.email) {
      byGoogleId.email = payload.email;
      await byGoogleId.save();
    }
    return issueSessionForUser(byGoogleId);
  }

  // 2. Look up by email — existing password-based account being linked for the first time.
  const existingUser = await usersService.findByEmail(payload.email);
  if (existingUser) {
    if (!existingUser.isActive) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Account is deactivated');
    }
    // Link the Google identity to the existing account (one-time).
    existingUser.googleId = payload.sub;
    await existingUser.save();
    return issueSessionForUser(existingUser);
  }

  // 3. Invited-only onboarding via Google — no existing account found.
  const invite = await InviteModel.findOne({
    email: payload.email.toLowerCase(),
    status: 'PENDING',
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!invite) {
    throw new AppError(
      403,
      ERROR_CODES.INVITE_REQUIRED,
      'An active invitation is required to sign in with Google',
    );
  }

  let newUser;
  try {
    newUser = await usersService.createUserFromInvite({
      email: invite.email,
      name: payload.name?.trim() || invite.email.split('@')[0] || 'User',
      role: invite.role,
      googleId: payload.sub,
      propertyId: invite.propertyId?.toString(),
      unitId: invite.unitId?.toString(),
    });
  } catch (err) {
    // Two concurrent sign-in requests raced to provision the same account.
    // The second writer hits the unique email/googleId index — surface as 409 not 500.
    if (
      err instanceof Error &&
      'code' in err &&
      (err as unknown as { code: number }).code === 11000
    ) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'Account provisioning conflict — please try signing in again',
      );
    }
    throw err;
  }

  invite.status = 'ACCEPTED';
  invite.acceptedAt = new Date();
  await invite.save();

  return issueSessionForUser(newUser);
}

export async function refreshSession(refreshToken: string | undefined): Promise<AuthSessionTokens> {
  if (!refreshToken) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Missing refresh token');
  }

  const env = getEnv();
  let decoded: { sub: string };
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { sub: string };
  } catch {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Invalid or expired refresh token');
  }

  const user = await usersService.findById(decoded.sub);
  if (!user || !user.isActive || !user.refreshTokenHash) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Session is no longer active');
  }

  if (user.refreshTokenHash !== hashToken(refreshToken)) {
    throw new AppError(401, ERROR_CODES.UNAUTHORIZED, 'Refresh token has been revoked');
  }

  return issueSessionForUser(user);
}

export async function logout(userId: string): Promise<void> {
  const user = await usersService.findById(userId);
  if (user) {
    user.refreshTokenHash = undefined;
    await user.save();
  }
}

export async function forgotPassword(email: string): Promise<void> {
  const user = await usersService.findByEmail(email);
  if (!user || !user.isActive) {
    return; // Prevent email enumeration
  }

  const rawToken = generateRandomToken();
  await PasswordResetTokenModel.create({
    userId: user._id,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  const env = getEnv();
  if (env.NODE_ENV !== 'production') {
    logger.info(
      { email: user.email, resetUrl: `${env.CLIENT_URL}/reset-password?token=${rawToken}` },
      'Password reset link generated',
    );
  }
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const tokenHash = hashToken(token);
  const record = await PasswordResetTokenModel.findOne({
    tokenHash,
    usedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  });

  if (!record) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid or expired reset token');
  }

  const user = await usersService.findById(record.userId.toString());
  if (!user || !user.isActive) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Account is unavailable');
  }

  user.passwordHash = await argon2.hash(newPassword);
  user.refreshTokenHash = undefined;
  await user.save();

  record.usedAt = new Date();
  await record.save();
}

export async function createInvite(
  manager: AuthUser,
  input: CreateInviteInput,
): Promise<{ invite: InviteDocument; inviteUrl: string }> {
  const existingUser = await usersService.findByEmail(input.email);
  if (existingUser) {
    throw new AppError(409, ERROR_CODES.CONFLICT, 'A user with this email already exists');
  }

  if (input.propertyId) {
    await propertiesService.assertManagerOwnsProperty(input.propertyId, manager.id);
    if (input.unitId) {
      const unit = await propertiesService.assertUnitInProperty(input.unitId, input.propertyId);
      if (!unit.isActive) {
        throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Unit is inactive');
      }
    }
  }

  // Revoke any prior pending invites for this email so only the latest link is valid
  await InviteModel.updateMany(
    { email: input.email.toLowerCase(), status: 'PENDING' },
    { $set: { status: 'REVOKED' } },
  );

  const rawToken = generateRandomToken();
  const invite = await InviteModel.create({
    email: input.email.toLowerCase(),
    role: input.role,
    propertyId: input.propertyId ? parseObjectId(input.propertyId, 'propertyId') : undefined,
    unitId: input.unitId ? parseObjectId(input.unitId, 'unitId') : undefined,
    tokenHash: hashToken(rawToken),
    status: 'PENDING',
    invitedBy: parseObjectId(manager.id, 'managerId'),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  const env = getEnv();
  return {
    invite,
    inviteUrl: `${env.CLIENT_URL}/accept-invite?token=${rawToken}`,
  };
}

export async function verifyInviteToken(rawToken: string): Promise<{
  email: string;
  role: string;
  propertyId?: string;
  unitId?: string;
}> {
  const invite = await InviteModel.findOne({
    tokenHash: hashToken(rawToken),
    status: 'PENDING',
    expiresAt: { $gt: new Date() },
  });

  if (!invite) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Invite is invalid or expired');
  }

  return {
    email: invite.email,
    role: invite.role,
    propertyId: invite.propertyId?.toString(),
    unitId: invite.unitId?.toString(),
  };
}

export async function acceptInvite(input: AcceptInviteInput): Promise<AuthSessionTokens> {
  const invite = await InviteModel.findOne({
    tokenHash: hashToken(input.token),
    status: 'PENDING',
    expiresAt: { $gt: new Date() },
  });

  if (!invite) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invite is invalid or expired');
  }

  const existingUser = await usersService.findByEmail(invite.email);
  if (existingUser) {
    throw new AppError(409, ERROR_CODES.CONFLICT, 'An account already exists for this email');
  }

  const passwordHash = await argon2.hash(input.password);
  const user = await usersService.createUserFromInvite({
    email: invite.email,
    name: input.name,
    role: invite.role,
    passwordHash,
    propertyId: invite.propertyId?.toString(),
    unitId: invite.unitId?.toString(),
  });

  invite.status = 'ACCEPTED';
  invite.acceptedAt = new Date();
  await invite.save();

  return issueSessionForUser(user);
}

export async function listInvites(
  managerId: string,
  query: ListInvitesQuery,
): Promise<{ data: InviteDocument[]; pagination: PaginationMeta }> {
  let propertyIds: string[];
  if (query.propertyId) {
    await propertiesService.assertManagerOwnsProperty(query.propertyId, managerId);
    propertyIds = [query.propertyId];
  } else {
    propertyIds = await propertiesService.getManagerPropertyIds(managerId);
  }

  const filter: Record<string, unknown> = {
    $or: [
      { propertyId: { $in: propertyIds.map((id) => parseObjectId(id, 'propertyId')) } },
      { invitedBy: parseObjectId(managerId, 'managerId'), role: ROLES.MANAGER },
    ],
  };
  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    InviteModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    InviteModel.countDocuments(filter),
  ]);

  return {
    data: docs,
    pagination: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function revokeInvite(managerId: string, inviteId: string): Promise<void> {
  const invite = await InviteModel.findById(parseObjectId(inviteId, 'inviteId'));
  if (!invite) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Invite not found');
  }

  if (invite.propertyId) {
    await propertiesService.assertManagerOwnsProperty(invite.propertyId.toString(), managerId);
  } else if (invite.invitedBy.toString() !== managerId) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Cannot revoke this invite');
  }

  invite.status = 'REVOKED';
  await invite.save();
}
