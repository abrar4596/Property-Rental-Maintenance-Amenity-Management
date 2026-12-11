import {
  ERROR_CODES,
  ROLES,
  type CreatePropertyInput,
  type CreateUnitInput,
  type ListUnitsQuery,
  type PaginationMeta,
  type PaginationQuery,
  type PropertyDto,
  type UnitDto,
  type UpdatePropertyInput,
  type UpdateUnitInput,
} from '@property-ops/shared';
import type { AuthUser } from '../../middleware/auth.js';
import { AppError } from '../../utils/AppError.js';
import { parseObjectId } from '../../utils/objectId.js';
import { buildPaginationMeta } from '../../utils/pagination.js';
import { PropertyModel, type PropertyDocument } from './property.model.js';
import { UnitModel, type UnitDocument } from './unit.model.js';
import { getOccupiedUnitIds } from '../users/users.service.js';

function toPropertyDto(doc: PropertyDocument): PropertyDto {
  return {
    id: doc._id.toString(),
    name: doc.name,
    address: doc.address,
    timezone: doc.timezone,
    managerId: doc.managerId.toString(),
    isActive: doc.isActive,
    createdAt: doc.createdAt.toISOString(),
  };
}

function toUnitDto(doc: UnitDocument, occupied?: boolean): UnitDto {
  return {
    id: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    unitNumber: doc.unitNumber,
    floor: doc.floor,
    isActive: doc.isActive,
    ...(occupied !== undefined ? { occupied } : {}),
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function assertManagerOwnsProperty(
  propertyId: string,
  managerId: string,
): Promise<PropertyDocument> {
  const propObjectId = parseObjectId(propertyId, 'propertyId');
  const property = await PropertyModel.findById(propObjectId);
  if (!property) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Property not found');
  }
  if (property.managerId.toString() !== managerId) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'You do not own this property');
  }
  return property;
}

export async function assertUnitInProperty(
  unitId: string,
  propertyId: string,
): Promise<UnitDocument> {
  const unitObjectId = parseObjectId(unitId, 'unitId');
  const unit = await UnitModel.findById(unitObjectId);
  if (!unit || unit.propertyId.toString() !== propertyId) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Unit not found in this property');
  }
  return unit;
}

export async function getManagerPropertyIds(managerId: string): Promise<string[]> {
  const docs = await PropertyModel.find({ managerId: parseObjectId(managerId, 'managerId') })
    .select('_id')
    .lean();
  return docs.map((d) => d._id.toString());
}

export async function getOccupancyStats(propertyIds: string[]): Promise<{
  occupiedUnits: number;
  totalUnits: number;
  rate: number;
}> {
  if (propertyIds.length === 0) {
    return { occupiedUnits: 0, totalUnits: 0, rate: 0 };
  }
  const objectIds = propertyIds.map((id) => parseObjectId(id, 'propertyId'));
  const [activeUnits, occupiedSets] = await Promise.all([
    UnitModel.find({ propertyId: { $in: objectIds }, isActive: true })
      .select('_id')
      .lean(),
    Promise.all(propertyIds.map((id) => getOccupiedUnitIds(id))),
  ]);

  const occupiedAll = new Set<string>();
  for (const s of occupiedSets) {
    for (const unitId of s) occupiedAll.add(unitId);
  }

  const totalUnits = activeUnits.length;
  const occupiedUnits = activeUnits.filter((u) => occupiedAll.has(u._id.toString())).length;
  const rate = totalUnits > 0 ? Number((occupiedUnits / totalUnits).toFixed(4)) : 0;

  return { occupiedUnits, totalUnits, rate };
}

export async function listProperties(
  user: AuthUser,
  query: PaginationQuery,
): Promise<{ data: PropertyDto[]; pagination: PaginationMeta }> {
  const filter =
    user.role === ROLES.MANAGER
      ? { managerId: parseObjectId(user.id, 'userId') }
      : user.propertyId
        ? { _id: parseObjectId(user.propertyId, 'propertyId') }
        : { _id: null };

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    PropertyModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    PropertyModel.countDocuments(filter),
  ]);

  return {
    data: docs.map(toPropertyDto),
    pagination: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createProperty(
  managerId: string,
  input: CreatePropertyInput,
): Promise<PropertyDto> {
  const doc = await PropertyModel.create({
    name: input.name,
    address: input.address,
    timezone: input.timezone,
    managerId: parseObjectId(managerId, 'managerId'),
  });
  return toPropertyDto(doc);
}

export async function getPropertyById(user: AuthUser, propertyId: string): Promise<PropertyDto> {
  const propObjectId = parseObjectId(propertyId, 'propertyId');
  const doc = await PropertyModel.findById(propObjectId);
  if (!doc) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Property not found');
  }

  if (user.role === ROLES.MANAGER) {
    if (doc.managerId.toString() !== user.id) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'You do not own this property');
    }
  } else if (user.propertyId !== doc._id.toString()) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, 'Access denied to this property');
  }

  return toPropertyDto(doc);
}

export async function updateProperty(
  managerId: string,
  propertyId: string,
  input: UpdatePropertyInput,
): Promise<PropertyDto> {
  const property = await assertManagerOwnsProperty(propertyId, managerId);
  if (input.name !== undefined) property.name = input.name;
  if (input.address !== undefined) property.address = input.address;
  if (input.timezone !== undefined) property.timezone = input.timezone;
  if (input.isActive !== undefined) property.isActive = input.isActive;
  await property.save();
  return toPropertyDto(property);
}

export async function listUnits(
  managerId: string,
  propertyId: string,
  query: ListUnitsQuery,
): Promise<{ data: UnitDto[]; pagination: PaginationMeta }> {
  await assertManagerOwnsProperty(propertyId, managerId);
  const propObjectId = parseObjectId(propertyId, 'propertyId');

  const filter: Record<string, unknown> = { propertyId: propObjectId };
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total, occupiedSet] = await Promise.all([
    UnitModel.find(filter).sort({ unitNumber: 1 }).skip(skip).limit(query.limit),
    UnitModel.countDocuments(filter),
    getOccupiedUnitIds(propertyId),
  ]);

  return {
    data: docs.map((u) => toUnitDto(u, occupiedSet.has(u._id.toString()))),
    pagination: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createUnit(
  managerId: string,
  propertyId: string,
  input: CreateUnitInput,
): Promise<UnitDto> {
  await assertManagerOwnsProperty(propertyId, managerId);
  const propObjectId = parseObjectId(propertyId, 'propertyId');

  try {
    const unit = await UnitModel.create({
      propertyId: propObjectId,
      unitNumber: input.unitNumber,
      floor: input.floor,
    });
    return toUnitDto(unit, false);
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 11000) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Unit number already exists in this property');
    }
    throw err;
  }
}

export async function updateUnit(
  managerId: string,
  propertyId: string,
  unitId: string,
  input: UpdateUnitInput,
): Promise<UnitDto> {
  await assertManagerOwnsProperty(propertyId, managerId);
  const unit = await assertUnitInProperty(unitId, propertyId);

  if (input.unitNumber !== undefined) unit.unitNumber = input.unitNumber;
  if (input.floor !== undefined) unit.floor = input.floor;
  if (input.isActive !== undefined) unit.isActive = input.isActive;

  try {
    await unit.save();
    return toUnitDto(unit);
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 11000) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Unit number already exists in this property');
    }
    throw err;
  }
}
