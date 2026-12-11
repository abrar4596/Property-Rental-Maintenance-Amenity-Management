import {
  ERROR_CODES,
  type AmenityDto,
  type CreateAmenityInput,
  type ListAmenitiesQuery,
  type PaginationMeta,
  type UpdateAmenityInput,
} from '@property-ops/shared';
import type { AuthUser } from '../../middleware/auth.js';
import { AppError } from '../../utils/AppError.js';
import { parseObjectId } from '../../utils/objectId.js';
import { buildPaginationMeta } from '../../utils/pagination.js';
import * as propertiesService from '../properties/properties.service.js';
import { AmenityModel, type AmenityDocument } from './amenity.model.js';

function toAmenityDto(doc: AmenityDocument): AmenityDto {
  return {
    id: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    name: doc.name,
    description: doc.description,
    openTime: doc.openTime,
    closeTime: doc.closeTime,
    slotDurationMinutes: doc.slotDurationMinutes,
    maxSlotsPerBooking: doc.maxSlotsPerBooking,
    advanceBookingDays: doc.advanceBookingDays,
    isActive: doc.isActive,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function getAmenityOrThrow(amenityId: string): Promise<AmenityDocument> {
  const doc = await AmenityModel.findById(parseObjectId(amenityId, 'amenityId'));
  if (!doc) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Amenity not found');
  }
  return doc;
}

export async function listAmenities(
  user: AuthUser,
  propertyId: string,
  query: ListAmenitiesQuery,
): Promise<{ data: AmenityDto[]; pagination: PaginationMeta }> {
  await propertiesService.getPropertyById(user, propertyId);
  const propObjectId = parseObjectId(propertyId, 'propertyId');

  const filter: Record<string, unknown> = { propertyId: propObjectId };
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    AmenityModel.find(filter).sort({ name: 1 }).skip(skip).limit(query.limit),
    AmenityModel.countDocuments(filter),
  ]);

  return {
    data: docs.map(toAmenityDto),
    pagination: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createAmenity(
  managerId: string,
  propertyId: string,
  input: CreateAmenityInput,
): Promise<AmenityDto> {
  await propertiesService.assertManagerOwnsProperty(propertyId, managerId);
  const doc = await AmenityModel.create({
    propertyId: parseObjectId(propertyId, 'propertyId'),
    name: input.name,
    description: input.description,
    openTime: input.openTime,
    closeTime: input.closeTime,
    slotDurationMinutes: input.slotDurationMinutes,
    maxSlotsPerBooking: input.maxSlotsPerBooking,
    advanceBookingDays: input.advanceBookingDays,
  });
  return toAmenityDto(doc);
}

export async function updateAmenity(
  managerId: string,
  amenityId: string,
  input: UpdateAmenityInput,
): Promise<AmenityDto> {
  const doc = await getAmenityOrThrow(amenityId);
  await propertiesService.assertManagerOwnsProperty(doc.propertyId.toString(), managerId);

  if (input.name !== undefined) doc.name = input.name;
  if (input.description !== undefined) doc.description = input.description;
  if (input.openTime !== undefined) doc.openTime = input.openTime;
  if (input.closeTime !== undefined) doc.closeTime = input.closeTime;
  if (input.slotDurationMinutes !== undefined) doc.slotDurationMinutes = input.slotDurationMinutes;
  if (input.maxSlotsPerBooking !== undefined) doc.maxSlotsPerBooking = input.maxSlotsPerBooking;
  if (input.advanceBookingDays !== undefined) doc.advanceBookingDays = input.advanceBookingDays;
  if (input.isActive !== undefined) doc.isActive = input.isActive;

  await doc.save();
  return toAmenityDto(doc);
}

export async function getAmenitiesByProperties(
  propertyIds: string[],
): Promise<Array<{ id: string; name: string }>> {
  if (propertyIds.length === 0) return [];
  const docs = await AmenityModel.find({
    propertyId: { $in: propertyIds.map((id) => parseObjectId(id, 'propertyId')) },
  })
    .select('_id name')
    .sort({ name: 1 })
    .lean();
  return docs.map((d) => ({ id: d._id.toString(), name: d.name }));
}
