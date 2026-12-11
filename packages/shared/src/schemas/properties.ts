import { z } from 'zod';

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const createPropertySchema = z.object({
  name: z.string().trim().min(2, 'Property name must be at least 2 characters').max(120),
  address: z.string().trim().min(5, 'Address must be at least 5 characters').max(300),
  timezone: z.string().trim().default('UTC').refine(isValidTimeZone, 'Invalid IANA time zone'),
});

export const updatePropertySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().min(5).max(300).optional(),
  timezone: z.string().trim().refine(isValidTimeZone, 'Invalid IANA time zone').optional(),
  isActive: z.boolean().optional(),
});

export const createUnitSchema = z.object({
  unitNumber: z.string().trim().min(1, 'Unit number is required').max(30),
  floor: z.string().trim().max(30).optional(),
});

export const updateUnitSchema = z.object({
  unitNumber: z.string().trim().min(1).max(30).optional(),
  floor: z.string().trim().max(30).optional(),
  isActive: z.boolean().optional(),
});

export const listUnitsQuerySchema = z.object({
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export interface PropertyDto {
  id: string;
  name: string;
  address: string;
  timezone: string;
  managerId: string;
  isActive: boolean;
  createdAt: string;
}

export interface UnitDto {
  id: string;
  propertyId: string;
  unitNumber: string;
  floor?: string;
  isActive: boolean;
  occupied?: boolean;
  createdAt: string;
}

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
export type UpdatePropertyInput = z.infer<typeof updatePropertySchema>;
export type CreateUnitInput = z.infer<typeof createUnitSchema>;
export type UpdateUnitInput = z.infer<typeof updateUnitSchema>;
export type ListUnitsQuery = z.infer<typeof listUnitsQuerySchema>;
