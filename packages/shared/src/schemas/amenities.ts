import { z } from 'zod';
import { BOOKING_STATUS, type BookingStatus } from '../constants/index.js';

const timeHHmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export const createAmenitySchema = z
  .object({
    name: z.string().trim().min(2, 'Amenity name must be at least 2 characters').max(100),
    description: z.string().trim().max(500).optional(),
    openTime: z.string().regex(timeHHmmRegex, 'openTime must be HH:mm (24h)'),
    closeTime: z.string().regex(timeHHmmRegex, 'closeTime must be HH:mm (24h)'),
    slotDurationMinutes: z.coerce.number().int().min(15).max(240),
    maxSlotsPerBooking: z.coerce.number().int().min(1).max(8).default(2),
    advanceBookingDays: z.coerce.number().int().min(1).max(60).default(14),
  })
  .refine((data) => toMinutes(data.closeTime) > toMinutes(data.openTime), {
    path: ['closeTime'],
    message: 'closeTime must be after openTime on the same day',
  });

export const updateAmenitySchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  openTime: z.string().regex(timeHHmmRegex, 'openTime must be HH:mm (24h)').optional(),
  closeTime: z.string().regex(timeHHmmRegex, 'closeTime must be HH:mm (24h)').optional(),
  slotDurationMinutes: z.coerce.number().int().min(15).max(240).optional(),
  maxSlotsPerBooking: z.coerce.number().int().min(1).max(8).optional(),
  advanceBookingDays: z.coerce.number().int().min(1).max(60).optional(),
  isActive: z.boolean().optional(),
});

export const listAmenitiesQuerySchema = z.object({
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const availabilityQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
});

export const createBookingSchema = z
  .object({
    amenityId: z.string().min(1, 'amenityId is required'),
    startTime: z.string().datetime({ message: 'startTime must be an ISO UTC timestamp' }),
    endTime: z.string().datetime({ message: 'endTime must be an ISO UTC timestamp' }),
  })
  .refine((d) => new Date(d.endTime).getTime() > new Date(d.startTime).getTime(), {
    path: ['endTime'],
    message: 'endTime must be after startTime',
  });

export const listBookingsQuerySchema = z.object({
  propertyId: z.string().optional(),
  amenityId: z.string().optional(),
  status: z.enum([BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CANCELLED]).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export interface AmenityDto {
  id: string;
  propertyId: string;
  name: string;
  description?: string;
  openTime: string;
  closeTime: string;
  slotDurationMinutes: number;
  maxSlotsPerBooking: number;
  advanceBookingDays: number;
  isActive: boolean;
  createdAt: string;
}

export interface AvailabilitySlotDto {
  slotStart: string;
  slotEnd: string;
  available: boolean;
}

export interface AmenityAvailabilityDto {
  date: string;
  timezone: string;
  slots: AvailabilitySlotDto[];
}

export interface BookingDto {
  id: string;
  propertyId: string;
  amenityId: string;
  userId: string;
  unitId?: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  cancelledAt?: string;
  cancelledBy?: string;
  createdAt: string;
}

export type CreateAmenityInput = z.infer<typeof createAmenitySchema>;
export type UpdateAmenityInput = z.infer<typeof updateAmenitySchema>;
export type ListAmenitiesQuery = z.infer<typeof listAmenitiesQuerySchema>;
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
