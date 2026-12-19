import { z } from 'zod';
import { ROLES } from '../constants/index.js';

export const listUsersQuerySchema = z.object({
  propertyId: z.string().optional(),
  role: z.enum([ROLES.TENANT, ROLES.STAFF, ROLES.MANAGER]).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const reassignUnitSchema = z.object({
  unitId: z.string().min(1, 'unitId is required'),
});

export const linkTenantSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  propertyId: z.string().min(1, 'propertyId is required'),
  unitId: z.string().min(1, 'unitId is required'),
});

export interface UserDto {
  id: string;
  email: string;
  name: string;
  role: (typeof ROLES)[keyof typeof ROLES];
  propertyId?: string;
  unitId?: string;
  isActive: boolean;
  createdAt: string;
}

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type ReassignUnitInput = z.infer<typeof reassignUnitSchema>;
export type LinkTenantInput = z.infer<typeof linkTenantSchema>;
