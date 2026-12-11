import mongoose from 'mongoose';
import { DateTime } from 'luxon';
import {
  BOOKING_STATUS,
  ERROR_CODES,
  ROLES,
  type AmenityAvailabilityDto,
  type BookingDto,
  type CreateBookingInput,
  type ListBookingsQuery,
  type PaginationMeta,
} from '@property-ops/shared';
import { domainEvents } from '../../events/domainEvents.js';
import type { AuthUser } from '../../middleware/auth.js';
import { AppError } from '../../utils/AppError.js';
import { parseObjectId } from '../../utils/objectId.js';
import { buildPaginationMeta } from '../../utils/pagination.js';
import * as amenitiesService from '../amenities/amenities.service.js';
import * as propertiesService from '../properties/properties.service.js';
import { AmenityBookingModel, type AmenityBookingDocument } from './booking.model.js';
import { BookingSlotModel } from './bookingSlot.model.js';

function toBookingDto(doc: AmenityBookingDocument): BookingDto {
  return {
    id: doc._id.toString(),
    propertyId: doc.propertyId.toString(),
    amenityId: doc.amenityId.toString(),
    userId: doc.userId.toString(),
    unitId: doc.unitId?.toString(),
    startTime: doc.startTime.toISOString(),
    endTime: doc.endTime.toISOString(),
    status: doc.status,
    cancelledAt: doc.cancelledAt?.toISOString(),
    cancelledBy: doc.cancelledBy?.toString(),
    createdAt: doc.createdAt.toISOString(),
  };
}

function generateLocalDaySlots(params: {
  dateStr: string;
  timezone: string;
  openTime: string;
  closeTime: string;
  slotDurationMinutes: number;
}): Array<{ slotStart: Date; slotEnd: Date }> {
  const [openH, openM] = params.openTime.split(':').map(Number);
  const [closeH, closeM] = params.closeTime.split(':').map(Number);

  const day = DateTime.fromISO(params.dateStr, { zone: params.timezone });
  if (!day.isValid) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid date');
  }

  let cursor = day.set({ hour: openH ?? 0, minute: openM ?? 0, second: 0, millisecond: 0 });
  const closeDt = day.set({ hour: closeH ?? 0, minute: closeM ?? 0, second: 0, millisecond: 0 });

  const slots: Array<{ slotStart: Date; slotEnd: Date }> = [];
  while (cursor.plus({ minutes: params.slotDurationMinutes }) <= closeDt) {
    const next = cursor.plus({ minutes: params.slotDurationMinutes });
    slots.push({
      slotStart: cursor.toUTC().toJSDate(),
      slotEnd: next.toUTC().toJSDate(),
    });
    cursor = next;
  }
  return slots;
}

function isConflictError(err: unknown): boolean {
  const code = (err as { code?: number }).code;
  const labels = (err as { errorLabels?: string[] }).errorLabels;
  return code === 11000 || code === 112 || Boolean(labels?.includes('TransientTransactionError'));
}

export async function getAvailability(
  user: AuthUser,
  amenityId: string,
  dateStr: string,
): Promise<AmenityAvailabilityDto> {
  const amenity = await amenitiesService.getAmenityOrThrow(amenityId);
  const property = await propertiesService.getPropertyById(user, amenity.propertyId.toString());

  const slots = generateLocalDaySlots({
    dateStr,
    timezone: property.timezone,
    openTime: amenity.openTime,
    closeTime: amenity.closeTime,
    slotDurationMinutes: amenity.slotDurationMinutes,
  });

  if (slots.length === 0) {
    return { date: dateStr, timezone: property.timezone, slots: [] };
  }

  const rangeStart = slots[0]!.slotStart;
  const rangeEnd = slots[slots.length - 1]!.slotEnd;

  const existing = await BookingSlotModel.find({
    amenityId: amenity._id,
    slotStart: { $gte: rangeStart, $lt: rangeEnd },
  })
    .select('slotStart')
    .lean();

  const takenMs = new Set(existing.map((s) => s.slotStart.getTime()));
  const nowMs = Date.now();

  return {
    date: dateStr,
    timezone: property.timezone,
    slots: slots.map((s) => ({
      slotStart: s.slotStart.toISOString(),
      slotEnd: s.slotEnd.toISOString(),
      available:
        amenity.isActive && s.slotStart.getTime() > nowMs && !takenMs.has(s.slotStart.getTime()),
    })),
  };
}

export async function createBooking(
  user: AuthUser,
  input: CreateBookingInput,
): Promise<BookingDto> {
  const amenity = await amenitiesService.getAmenityOrThrow(input.amenityId);
  if (!amenity.isActive) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Amenity is not active');
  }

  const property = await propertiesService.getPropertyById(user, amenity.propertyId.toString());

  const startLocal = DateTime.fromISO(input.startTime, { zone: 'utc' }).setZone(property.timezone);
  const endLocal = DateTime.fromISO(input.endTime, { zone: 'utc' }).setZone(property.timezone);

  if (!startLocal.isValid || !endLocal.isValid) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Invalid startTime or endTime');
  }

  const nowMs = Date.now();
  if (startLocal.toMillis() <= nowMs) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Booking must start in the future');
  }

  const maxDate = DateTime.now()
    .setZone(property.timezone)
    .startOf('day')
    .plus({ days: amenity.advanceBookingDays });
  if (startLocal.startOf('day') > maxDate) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      `Bookings can only be made up to ${amenity.advanceBookingDays} days in advance`,
    );
  }

  const localDateStr = startLocal.toISODate();
  if (!localDateStr || localDateStr !== endLocal.toISODate()) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Booking must start and end on the same local day',
    );
  }

  const daySlots = generateLocalDaySlots({
    dateStr: localDateStr,
    timezone: property.timezone,
    openTime: amenity.openTime,
    closeTime: amenity.closeTime,
    slotDurationMinutes: amenity.slotDurationMinutes,
  });

  const reqStartMs = startLocal.toMillis();
  const reqEndMs = endLocal.toMillis();

  const matchingSlots = daySlots.filter(
    (s) => s.slotStart.getTime() >= reqStartMs && s.slotEnd.getTime() <= reqEndMs,
  );

  if (
    matchingSlots.length === 0 ||
    matchingSlots[0]!.slotStart.getTime() !== reqStartMs ||
    matchingSlots[matchingSlots.length - 1]!.slotEnd.getTime() !== reqEndMs
  ) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Requested time range must align with amenity slot boundaries and opening hours',
    );
  }

  if (matchingSlots.length > amenity.maxSlotsPerBooking) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      `Maximum ${amenity.maxSlotsPerBooking} consecutive slots allowed per booking`,
    );
  }

  const session = await mongoose.startSession();
  try {
    let createdBooking: AmenityBookingDocument | null = null;

    await session.withTransaction(async () => {
      const [booking] = await AmenityBookingModel.create(
        [
          {
            propertyId: amenity.propertyId,
            amenityId: amenity._id,
            userId: parseObjectId(user.id, 'userId'),
            unitId: user.unitId ? parseObjectId(user.unitId, 'unitId') : undefined,
            startTime: new Date(reqStartMs),
            endTime: new Date(reqEndMs),
            status: BOOKING_STATUS.CONFIRMED,
          },
        ],
        { session },
      );

      await BookingSlotModel.insertMany(
        matchingSlots.map((slot) => ({
          amenityId: amenity._id,
          bookingId: booking!._id,
          slotStart: slot.slotStart,
          slotEnd: slot.slotEnd,
        })),
        { session },
      );

      createdBooking = booking!;
    });

    const dto = toBookingDto(createdBooking!);
    domainEvents.emitEvent('booking.created', {
      bookingId: dto.id,
      amenityId: dto.amenityId,
      propertyId: dto.propertyId,
    });
    return dto;
  } catch (err: unknown) {
    if (isConflictError(err)) {
      throw new AppError(
        409,
        ERROR_CODES.CONFLICT,
        'One or more requested slots are already booked',
      );
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

export async function listBookings(
  user: AuthUser,
  query: ListBookingsQuery,
): Promise<{ data: BookingDto[]; pagination: PaginationMeta }> {
  const filter: Record<string, unknown> = {};

  if (user.role === ROLES.TENANT) {
    filter.userId = parseObjectId(user.id, 'userId');
  } else {
    if (query.propertyId) {
      await propertiesService.assertManagerOwnsProperty(query.propertyId, user.id);
      filter.propertyId = parseObjectId(query.propertyId, 'propertyId');
    } else {
      const propIds = await propertiesService.getManagerPropertyIds(user.id);
      filter.propertyId = { $in: propIds.map((id) => parseObjectId(id, 'propertyId')) };
    }
  }

  if (query.amenityId) filter.amenityId = parseObjectId(query.amenityId, 'amenityId');
  if (query.status) filter.status = query.status;
  if (query.from || query.to) {
    filter.startTime = {
      ...(query.from ? { $gte: new Date(query.from) } : {}),
      ...(query.to ? { $lte: new Date(query.to) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    AmenityBookingModel.find(filter).sort({ startTime: -1 }).skip(skip).limit(query.limit),
    AmenityBookingModel.countDocuments(filter),
  ]);

  return {
    data: docs.map(toBookingDto),
    pagination: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function cancelBooking(user: AuthUser, bookingId: string): Promise<BookingDto> {
  const booking = await AmenityBookingModel.findById(parseObjectId(bookingId, 'bookingId'));
  if (!booking) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, 'Booking not found');
  }

  if (user.role === ROLES.TENANT) {
    if (booking.userId.toString() !== user.id) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, 'You can only cancel your own bookings');
    }
  } else {
    await propertiesService.assertManagerOwnsProperty(booking.propertyId.toString(), user.id);
  }

  if (booking.status === BOOKING_STATUS.CANCELLED) {
    throw new AppError(409, ERROR_CODES.CONFLICT, 'Booking is already cancelled');
  }

  if (booking.startTime.getTime() <= Date.now()) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_ERROR,
      'Cannot cancel a past or already-started booking',
    );
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      booking.status = BOOKING_STATUS.CANCELLED;
      booking.cancelledAt = new Date();
      booking.cancelledBy = parseObjectId(user.id, 'userId');
      await booking.save({ session });
      await BookingSlotModel.deleteMany({ bookingId: booking._id }, { session });
    });

    const dto = toBookingDto(booking);
    domainEvents.emitEvent('booking.cancelled', {
      bookingId: dto.id,
      amenityId: dto.amenityId,
      propertyId: dto.propertyId,
    });
    return dto;
  } finally {
    await session.endSession();
  }
}

export async function getBookingCountsByAmenity(
  propertyIds: string[],
  from?: Date,
  to?: Date,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (propertyIds.length === 0) return counts;

  const match: Record<string, unknown> = {
    propertyId: { $in: propertyIds.map((id) => parseObjectId(id, 'propertyId')) },
    status: BOOKING_STATUS.CONFIRMED,
  };
  if (from || to) {
    match.startTime = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    };
  }

  const rows = await AmenityBookingModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>(
    [{ $match: match }, { $group: { _id: '$amenityId', count: { $sum: 1 } } }],
  );

  for (const row of rows) {
    counts.set(row._id.toString(), row.count);
  }
  return counts;
}
