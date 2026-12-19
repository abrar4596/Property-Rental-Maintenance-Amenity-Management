import {
  ERROR_CODES,
  ROLES,
  type ListUsersQuery,
  type PaginationMeta,
  type Role,
  type UserDto,
} from '@property-ops/shared';
import { AppError } from '../../utils/AppError.js';
import { parseObjectId } from '../../utils/objectId.js';
import { buildPaginationMeta } from '../../utils/pagination.js';
import { UserModel, type UserDocument } from './user.model.js';
import * as propertiesService from '../properties/properties.service.js';

export function toUserDto(doc: UserDocument): UserDto {
  return {
    id: doc._id.toString(),
    email: doc.email,
    name: doc.name,
    role: doc.role,
    propertyId: doc.propertyId?.toString(),
    unitId: doc.unitId?.toString(),
    isActive: doc.isActive,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function getOccupiedUnitIds(propertyId: string): Promise<Set<string>> {
  const propObjectId = parseObjectId(propertyId, 'propertyId');
  const unitIds = await UserModel.distinct('unitId', {
    propertyId: propObjectId,
    role: ROLES.TENANT,
    isActive: true,
    unitId: { $ne: null },
  });
  return new Set(unitIds.map((id) => String(id)));
}

export async function findByEmail(email: string): Promise<UserDocument | null> {
  // Explicitly select passwordHash so the field is always returned regardless of any
  // future schema-level `select: false` added during hardening.
  return UserModel.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
}

export async function findByGoogleId(googleId: string): Promise<UserDocument | null> {
  return UserModel.findOne({ googleId });
}

export async function findById(userId: string): Promise<UserDocument | null> {
  return UserModel.findById(parseObjectId(userId, 'userId'));
}

export async function createUserFromInvite(params: {
  email: string;
  name: string;
  role: Role;
  passwordHash?: string;
  googleId?: string;
  propertyId?: string;
  unitId?: string;
}): Promise<UserDocument> {
  return UserModel.create({
    email: params.email.toLowerCase().trim(),
    name: params.name,
    role: params.role,
    passwordHash: params.passwordHash,
    googleId: params.googleId,
    propertyId: params.propertyId ? parseObjectId(params.propertyId, 'propertyId') : undefined,
    unitId: params.unitId ? parseObjectId(params.unitId, 'unitId') : undefined,
    isActive: true,
  });
}

export async function listUsers(
  managerId: string,
  query: ListUsersQuery,
): Promise<{ data: UserDto[]; pagination: PaginationMeta }> {
  let propertyIds: string[];
  if (query.propertyId) {
    await propertiesService.assertManagerOwnsProperty(query.propertyId, managerId);
    propertyIds = [query.propertyId];
  } else {
    propertyIds = await propertiesService.getManagerPropertyIds(managerId);
  }

  const filter: Record<string, unknown> = {
    propertyId: { $in: propertyIds.map((id) => parseObjectId(id, 'propertyId')) },
  };
  if (query.role) filter.role = query.role;
  if (query.isActive !== undefined) filter.isActive = query.isActive;

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    UserModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    UserModel.countDocuments(filter),
  ]);

  return {
    data: docs.map(toUserDto),
    pagination: buildPaginationMeta(query.page, query.limit, total),
  };
}

async function getManagedTargetUser(
  managerId: string,
  targetUserId: string,
): Promise<UserDocument> {
  const user = await UserModel.findById(parseObjectId(targetUserId, 'userId'));
  if (!user || !user.propertyId) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'User not found');
  }
  await propertiesService.assertManagerOwnsProperty(user.propertyId.toString(), managerId);
  return user;
}

export async function setUserActive(
  managerId: string,
  targetUserId: string,
  isActive: boolean,
): Promise<UserDto> {
  if (managerId === targetUserId) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Cannot deactivate your own account');
  }
  const user = await getManagedTargetUser(managerId, targetUserId);
  user.isActive = isActive;
  if (!isActive) {
    user.refreshTokenHash = undefined;
  }
  await user.save();
  return toUserDto(user);
}

export async function reassignTenantUnit(
  managerId: string,
  targetUserId: string,
  unitId: string,
): Promise<UserDto> {
  const user = await getManagedTargetUser(managerId, targetUserId);
  if (user.role !== ROLES.TENANT || !user.propertyId) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Only TENANT accounts have a unit');
  }
  const unit = await propertiesService.assertUnitInProperty(unitId, user.propertyId.toString());
  if (!unit.isActive) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Cannot assign tenant to inactive unit');
  }
  user.unitId = unit._id;
  await user.save();
  return toUserDto(user);
}

export async function linkUnassignedTenant(
  managerId: string,
  email: string,
  propertyId: string,
  unitId: string,
): Promise<UserDto> {
  await propertiesService.assertManagerOwnsProperty(propertyId, managerId);
  const unit = await propertiesService.assertUnitInProperty(unitId, propertyId);
  if (!unit.isActive) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Cannot assign tenant to inactive unit');
  }

  const user = await UserModel.findOneAndUpdate(
    {
      email: email.toLowerCase().trim(),
      role: ROLES.TENANT,
      isActive: true,
      propertyId: null,
      unitId: null,
    },
    {
      $set: {
        propertyId: unit.propertyId,
        unitId: unit._id,
      },
    },
    { new: true, runValidators: true },
  );

  if (!user) {
    throw new AppError(
      404,
      ERROR_CODES.NOT_FOUND,
      'No active unassigned tenant account was found for this email',
    );
  }

  return toUserDto(user);
}
