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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{heading}</h1>
          <p className="mt-0.5 text-xs text-slate-500">Auto-refreshes every 20s while active.</p>
        </div>

        {user?.role === ROLES.TENANT && (
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            {showCreate ? 'Close Form' : 'New Request'}
          </button>
        )}
      </div>

      {showCreate && user?.role === ROLES.TENANT && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Report an Issue</h2>
          <CreateTicketForm onCreated={() => setShowCreate(false)} />
        </section>
      )}

      <section className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:text-sm"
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
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:text-sm"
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
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs sm:text-sm"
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
            <div key={n} className="h-20 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      )}

      {isError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">
            {error instanceof Error ? error.message : 'Failed to load tickets.'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-2 rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {data && data.data.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm text-slate-600">No maintenance tickets match the current view.</p>
          {user?.role === ROLES.TENANT && !showCreate && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white"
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
              className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-400"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                  {ticket.title}
                </h2>
                <StatusBadge status={ticket.status} />
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-slate-600 sm:text-sm">
                {ticket.description}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  {ticket.category}
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  {ticket.priority}
                </span>
                <span>{new Date(ticket.createdAt).toLocaleString()}</span>
              </div>
            </Link>
          ))}

          {data.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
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
                className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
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
