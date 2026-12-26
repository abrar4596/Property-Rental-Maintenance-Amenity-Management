import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ROLES,
  type ManagerDashboardDto,
  type PaginationMeta,
  type PropertyDto,
  type TenantDashboardDto,
  type TicketDto,
} from '@property-ops/shared';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../auth/AuthContext.js';
import { StatusBadge } from '../maintenance/StatusBadge.js';

function TenantHome() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', 'tenant'],
    queryFn: () => apiFetch<{ data: TenantDashboardDto }>('/dashboard/tenant'),
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  if (isLoading) return <div className="h-32 animate-pulse rounded-xl bg-zinc-900" />;
  if (isError) {
    return (
      <div className="rounded-xl border border-red-900/70 bg-red-950/50 p-4">
        <p className="text-sm text-red-200">
          {error instanceof Error ? error.message : 'Failed to load dashboard.'}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-2 rounded border border-red-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-red-200 hover:bg-zinc-800"
        >
          Retry
        </button>
      </div>
    );
  }

  const dash = data?.data;
  if (!dash) return null;

  return (
    <div className="reveal-up space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">Open Maintenance Tickets</p>
            <span className="text-[11px] font-mono text-zinc-500">01</span>
          </div>
          <p className="mt-1 text-2xl font-bold text-zinc-50">{dash.openTicketsCount}</p>
          <Link
            to="/maintenance"
            className="mt-2 inline-block text-xs font-medium text-amber-300 underline underline-offset-4 hover:text-amber-200"
          >
            View or report an issue
          </Link>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">Upcoming Amenity Bookings</p>
            <span className="text-[11px] font-mono text-zinc-500">02</span>
          </div>
          <p className="mt-1 text-2xl font-bold text-zinc-50">{dash.upcomingBookings.length}</p>
          <Link
            to="/amenities"
            className="mt-2 inline-block text-xs font-medium text-amber-300 underline underline-offset-4 hover:text-amber-200"
          >
            Book an amenity
          </Link>
        </div>
      </div>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
        <h2 className="text-sm font-semibold text-zinc-50">Recent Tickets</h2>
        {dash.recentTickets.length === 0 ? (
          <p className="mt-2 text-xs text-zinc-400">No maintenance tickets yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-800">
            {dash.recentTickets.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <Link
                  to={`/maintenance/${t.id}`}
                  className="font-medium text-zinc-100 underline underline-offset-4 hover:text-amber-300"
                >
                  {t.title}
                </Link>
                <StatusBadge status={t.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
        <h2 className="text-sm font-semibold text-zinc-50">Upcoming Bookings</h2>
        {dash.upcomingBookings.length === 0 ? (
          <p className="mt-2 text-xs text-zinc-400">No upcoming bookings.</p>
        ) : (
          <ul className="mt-3 divide-y divide-zinc-800">
            {dash.upcomingBookings.map((b) => (
              <li key={b.id} className="py-2 text-xs text-zinc-300">
                {new Date(b.startTime).toLocaleString()} –{' '}
                {new Date(b.endTime).toLocaleTimeString()}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StaffHome() {
  const { data, isLoading } = useQuery({
    queryKey: ['tickets', 'staff-home'],
    queryFn: () =>
      apiFetch<{ data: TicketDto[]; pagination: PaginationMeta }>('/tickets?page=1&limit=5'),
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });

  if (isLoading) return <div className="h-32 animate-pulse rounded-xl bg-zinc-900" />;

  const tickets = data?.data ?? [];
  return (
    <section className="reveal-up rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-zinc-50">Assigned Maintenance Queue</h2>
        <Link
          to="/maintenance"
          className="text-xs font-medium text-amber-300 underline underline-offset-4 hover:text-amber-200"
        >
          Open full queue
        </Link>
      </div>
      {tickets.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-400">No tickets assigned to you right now.</p>
      ) : (
        <ul className="mt-3 divide-y divide-zinc-800">
          {tickets.map((t) => (
            <li key={t.id} className="flex items-center justify-between py-2 text-sm">
              <Link
                to={`/maintenance/${t.id}`}
                className="font-medium text-zinc-100 underline underline-offset-4 hover:text-amber-300"
              >
                {t.title}
              </Link>
              <StatusBadge status={t.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ManagerOverview() {
  const [propertyId, setPropertyId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const propertiesQuery = useQuery({
    queryKey: ['properties'],
    queryFn: () =>
      apiFetch<{ data: PropertyDto[]; pagination: PaginationMeta }>('/properties?page=1&limit=50'),
  });

  const params = new URLSearchParams();
  if (propertyId) params.set('propertyId', propertyId);
  if (fromDate) params.set('from', new Date(`${fromDate}T00:00:00.000Z`).toISOString());
  if (toDate) params.set('to', new Date(`${toDate}T23:59:59.999Z`).toISOString());

  const queryString = params.toString();
  const dashboardQuery = useQuery({
    queryKey: ['dashboard', 'manager', { propertyId, fromDate, toDate }],
    queryFn: () =>
      apiFetch<{ data: ManagerDashboardDto }>(
        `/dashboard/manager${queryString ? `?${queryString}` : ''}`,
      ),
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const properties = propertiesQuery.data?.data ?? [];
  const kpis = dashboardQuery.data?.data;

  return (
    <div className="reveal-up space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/80 p-3">
        <select
          aria-label="Filter by property"
          value={propertyId}
          onChange={(e) => setPropertyId(e.target.value)}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
        >
          <option value="">All Properties</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
        />
        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
        />
      </div>

      {dashboardQuery.isLoading && (
        <div className="grid gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-xl bg-zinc-900" />
          ))}
        </div>
      )}

      {dashboardQuery.isError && (
        <div className="rounded-xl border border-red-900/70 bg-red-950/50 p-4">
          <p className="text-sm text-red-200">Failed to load manager metrics.</p>
          <button
            type="button"
            onClick={() => void dashboardQuery.refetch()}
            className="mt-2 rounded border border-red-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-red-200"
          >
            Retry
          </button>
        </div>
      )}

      {kpis && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-400">Tickets by Status</p>
                <span className="text-[11px] font-mono text-zinc-500">01</span>
              </div>
              <div className="mt-2 space-y-1 text-xs text-zinc-200">
                <div>Pending: {kpis.ticketsByStatus.PENDING}</div>
                <div>In Progress: {kpis.ticketsByStatus.IN_PROGRESS}</div>
                <div>Completed: {kpis.ticketsByStatus.COMPLETED}</div>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-400">Completion Rate</p>
                <span className="text-[11px] font-mono text-zinc-500">02</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-zinc-50">
                {Math.round(kpis.completionRate * 100)}%
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-400">Avg Resolution Time</p>
                <span className="text-[11px] font-mono text-zinc-500">03</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-300">{kpis.avgResolutionHours}h</p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-400">Unit Occupancy</p>
                <span className="text-[11px] font-mono text-zinc-500">04</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-zinc-50">
                {Math.round(kpis.occupancy.rate * 100)}%
              </p>
              <p className="text-xs text-zinc-400">
                {kpis.occupancy.occupiedUnits} / {kpis.occupancy.totalUnits} units
              </p>
            </div>
          </div>

          <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
            <h2 className="text-base font-semibold text-zinc-50">Amenity Usage</h2>
            {kpis.amenityUsage.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-400">No amenities configured.</p>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-800">
                {kpis.amenityUsage.map((item) => (
                  <li
                    key={item.amenityId}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <span className="font-medium text-zinc-100">{item.name}</span>
                    <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                      {item.bookingCount} bookings
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-zinc-50 [text-wrap:balance]">
            {user?.role === ROLES.MANAGER ? 'Operations Dashboard' : `Welcome, ${user?.name}`}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">Live overview · auto-refreshes every 20s</p>
        </div>
        <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
          {user?.role ?? 'PORTAL'}
        </span>
      </div>

      {user?.role === ROLES.MANAGER && <ManagerOverview />}
      {user?.role === ROLES.TENANT && <TenantHome />}
      {user?.role === ROLES.STAFF && <StaffHome />}
    </div>
  );
}
