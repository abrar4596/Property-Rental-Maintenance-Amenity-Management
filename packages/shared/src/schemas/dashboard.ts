import { z } from 'zod';
import type { TicketDto } from './tickets.js';
import type { BookingDto } from './amenities.js';

export const managerDashboardQuerySchema = z.object({
  propertyId: z.string().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export interface TenantDashboardDto {
  openTicketsCount: number;
  recentTickets: TicketDto[];
  upcomingBookings: BookingDto[];
}

export interface ManagerDashboardDto {
  ticketsByStatus: {
    PENDING: number;
    IN_PROGRESS: number;
    COMPLETED: number;
  };
  completionRate: number;
  avgResolutionHours: number;
  occupancy: {
    occupiedUnits: number;
    totalUnits: number;
    rate: number;
  };
  amenityUsage: Array<{
    amenityId: string;
    name: string;
    bookingCount: number;
  }>;
}

export type ManagerDashboardQuery = z.infer<typeof managerDashboardQuerySchema>;
