import { z } from 'zod';
import {
  ROLES,
  TICKET_CATEGORY,
  TICKET_PRIORITY,
  TICKET_STATUS,
  type Role,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from '../constants/index.js';

export const ticketPhotoSchema = z.object({
  url: z.string().url('Photo URL must be valid'),
  publicId: z.string().min(1, 'Photo publicId is required'),
});

export const createTicketSchema = z.object({
  propertyId: z.string().optional(),
  unitId: z.string().optional(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(2000),
  category: z.enum([
    TICKET_CATEGORY.PLUMBING,
    TICKET_CATEGORY.ELECTRICAL,
    TICKET_CATEGORY.APPLIANCE,
    TICKET_CATEGORY.HVAC,
    TICKET_CATEGORY.GENERAL,
  ]),
  priority: z
    .enum([
      TICKET_PRIORITY.LOW,
      TICKET_PRIORITY.MEDIUM,
      TICKET_PRIORITY.HIGH,
      TICKET_PRIORITY.URGENT,
    ])
    .default(TICKET_PRIORITY.MEDIUM),
  photos: z.array(ticketPhotoSchema).max(3, 'Maximum 3 photos allowed').default([]),
});

export const assignTicketSchema = z.object({
  assignedTo: z.string().min(1, 'Staff user ID is required'),
  note: z.string().trim().max(500).optional(),
});

export const updateTicketStatusSchema = z.object({
  status: z.enum([TICKET_STATUS.IN_PROGRESS, TICKET_STATUS.COMPLETED]),
  note: z.string().trim().max(500).optional(),
});

export const listTicketsQuerySchema = z.object({
  propertyId: z.string().optional(),
  status: z
    .enum([TICKET_STATUS.PENDING, TICKET_STATUS.IN_PROGRESS, TICKET_STATUS.COMPLETED])
    .optional(),
  category: z
    .enum([
      TICKET_CATEGORY.PLUMBING,
      TICKET_CATEGORY.ELECTRICAL,
      TICKET_CATEGORY.APPLIANCE,
      TICKET_CATEGORY.HVAC,
      TICKET_CATEGORY.GENERAL,
    ])
    .optional(),
  priority: z
    .enum([
      TICKET_PRIORITY.LOW,
      TICKET_PRIORITY.MEDIUM,
      TICKET_PRIORITY.HIGH,
      TICKET_PRIORITY.URGENT,
    ])
    .optional(),
  assignedTo: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export interface TicketPhotoDto {
  url: string;
  publicId: string;
}

export interface TicketHistoryEntryDto {
  action: 'CREATED' | 'ASSIGNED' | 'STATUS_CHANGED';
  fromStatus?: TicketStatus;
  toStatus?: TicketStatus;
  assignedTo?: string;
  actorId: string;
  actorRole: Role;
  note?: string;
  timestamp: string;
}

export interface TicketDto {
  id: string;
  propertyId: string;
  unitId: string;
  createdBy: string;
  assignedTo?: string;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  photos: TicketPhotoDto[];
  history: TicketHistoryEntryDto[];
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UploadSignatureDto {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  folder: string;
  maxFileSize: number;
  allowedFormats: string[];
}

export const ALLOWED_TICKET_ROLES = [ROLES.TENANT, ROLES.STAFF, ROLES.MANAGER] as const;

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type AssignTicketInput = z.infer<typeof assignTicketSchema>;
export type UpdateTicketStatusInput = z.infer<typeof updateTicketStatusSchema>;
export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;
