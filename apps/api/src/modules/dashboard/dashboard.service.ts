import {
  BOOKING_STATUS,
  TICKET_STATUS,
  type ManagerDashboardDto,
  type ManagerDashboardQuery,
  type TenantDashboardDto,
} from '@property-ops/shared';
import type { AuthUser } from '../../middleware/auth.js';
import * as amenitiesService from '../amenities/amenities.service.js';
import * as bookingsService from '../bookings/bookings.service.js';
import * as propertiesService from '../properties/properties.service.js';
import * as ticketsService from '../tickets/tickets.service.js';

export async function getTenantDashboard(user: AuthUser): Promise<TenantDashboardDto> {
  const [pendingRes, inProgressRes, recentRes, bookingsRes] = await Promise.all([
    ticketsService.listTickets(user, { status: TICKET_STATUS.PENDING, page: 1, limit: 1 }),
    ticketsService.listTickets(user, { status: TICKET_STATUS.IN_PROGRESS, page: 1, limit: 1 }),
    ticketsService.listTickets(user, { page: 1, limit: 5 }),
    bookingsService.listBookings(user, {
      status: BOOKING_STATUS.CONFIRMED,
      from: new Date().toISOString(),
      page: 1,
      limit: 5,
    }),
  ]);

  return {
    openTicketsCount: pendingRes.pagination.total + inProgressRes.pagination.total,
    recentTickets: recentRes.data,
    upcomingBookings: bookingsRes.data,
  };
}

export async function getManagerDashboard(
  managerId: string,
  query: ManagerDashboardQuery,
): Promise<ManagerDashboardDto> {
  let propertyIds: string[];
  if (query.propertyId) {
    await propertiesService.assertManagerOwnsProperty(query.propertyId, managerId);
    propertyIds = [query.propertyId];
  } else {
    propertyIds = await propertiesService.getManagerPropertyIds(managerId);
  }

  const from = query.from ? new Date(query.from) : undefined;
  const to = query.to ? new Date(query.to) : undefined;

  const [ticketStats, occupancy, amenities, bookingCounts] = await Promise.all([
    ticketsService.getTicketStatsForProperties(propertyIds, from, to),
    propertiesService.getOccupancyStats(propertyIds),
    amenitiesService.getAmenitiesByProperties(propertyIds),
    bookingsService.getBookingCountsByAmenity(propertyIds, from, to),
  ]);

  return {
    ticketsByStatus: ticketStats.ticketsByStatus,
    completionRate: ticketStats.completionRate,
    avgResolutionHours: ticketStats.avgResolutionHours,
    occupancy,
    amenityUsage: amenities.map((a) => ({
      amenityId: a.id,
      name: a.name,
      bookingCount: bookingCounts.get(a.id) ?? 0,
    })),
  };
}
