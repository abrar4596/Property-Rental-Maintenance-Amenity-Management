import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ROLES,
  TICKET_CATEGORY,
  TICKET_PRIORITY,
  TICKET_STATUS,
  type PaginationMeta,
  type TicketDto,
} from '@property-ops/shared';
import { apiFetch } from '../../api/client.js';
import { useAuth } from '../auth/AuthContext.js';
import { CreateTicketForm } from './CreateTicketForm.js';
import { StatusBadge } from './StatusBadge.js';

export function MaintenancePage() {
  const { user } = useAuth();
  const [showCreate, setShowCreate] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page), limit: '20' });
  if (statusFilter) params.set('status', statusFilter);
  if (categoryFilter) params.set('category', categoryFilter);
  if (priorityFilter) params.set('priority', priorityFilter);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['tickets', { page, statusFilter, categoryFilter, priorityFilter }],
    queryFn: () =>
      apiFetch<{ data: TicketDto[]; pagination: PaginationMeta }>(`/tickets?${params.toString()}`),
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const heading =
    user?.role === ROLES.MANAGER
      ? 'Maintenance Triage Board'
      : user?.role === ROLES.STAFF
        ? 'My Assigned Queue'
        : 'My Maintenance Requests';

  return (
    <div className="reveal-up space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-zinc-50 [text-wrap:balance]">{heading}</h1>
          <p className="mt-0.5 text-xs text-zinc-400">Auto-refreshes every 20s while active.</p>
        </div>

        {user?.role === ROLES.TENANT && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            {showCreate ? 'Close Form' : 'New Request'}
          </button>
        )}
      </div>

      {showCreate && user?.role === ROLES.TENANT && (
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-semibold text-zinc-50">Report an Issue</h2>
          <CreateTicketForm onCreated={() => setShowCreate(false)} />
        </section>
      )}

      <section className="flex flex-wrap gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 p-3">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300 sm:text-sm"
        >
          <option value="">All Statuses</option>
          {Object.values(TICKET_STATUS).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300 sm:text-sm"
        >
          <option value="">All Categories</option>
          {Object.values(TICKET_CATEGORY).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300 sm:text-sm"
        >
          <option value="">All Priorities</option>
          {Object.values(TICKET_PRIORITY).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </section>

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 animate-pulse rounded-xl bg-zinc-900" />
          ))}
        </div>
      )}

      {isError && (
        <div className="rounded-xl border border-red-900/70 bg-red-950/50 p-4">
          <p className="text-sm text-red-200">
            {error instanceof Error ? error.message : 'Failed to load tickets.'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-2 rounded-md border border-red-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-red-200"
          >
            Retry
          </button>
        </div>
      )}

      {data && data.data.length === 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-6 text-center">
          <p className="text-sm text-zinc-400">No maintenance tickets match the current view.</p>
          {user?.role === ROLES.TENANT && !showCreate && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="mt-3 rounded-lg bg-amber-300 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-200"
            >
              Submit your first request
            </button>
          )}
        </div>
      )}

      {data && data.data.length > 0 && (
        <div className="space-y-3">
          {data.data.map((ticket) => (
            <Link
              key={ticket.id}
              to={`/maintenance/${ticket.id}`}
              className="block rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 transition-colors hover:border-zinc-600"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-50 sm:text-base">{ticket.title}</h2>
                <StatusBadge status={ticket.status} />
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-zinc-300 sm:text-sm">
                {ticket.description}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-200">
                  {ticket.category}
                </span>
                <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-200">
                  {ticket.priority}
                </span>
                <span>{new Date(ticket.createdAt).toLocaleString()}</span>
              </div>
            </Link>
          ))}

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-zinc-400">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-zinc-700 px-3 py-1 text-zinc-200 disabled:opacity-40"
              >
                Previous
              </button>
              <span>
                Page {data.pagination.page} of {data.pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-zinc-700 px-3 py-1 text-zinc-200 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
