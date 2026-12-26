import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ROLES,
  TICKET_STATUS,
  type PaginationMeta,
  type TicketDto,
  type UserDto,
} from '@property-ops/shared';
import { ApiClientError, apiFetch } from '../../api/client.js';
import { useAuth } from '../auth/AuthContext.js';
import { StatusBadge } from './StatusBadge.js';

export function TicketDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedStaff, setSelectedStaff] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const ticketQuery = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => apiFetch<{ data: { ticket: TicketDto } }>(`/tickets/${id}`),
    enabled: Boolean(id),
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const ticket = ticketQuery.data?.data.ticket;

  const staffQuery = useQuery({
    queryKey: ['staff', ticket?.propertyId],
    queryFn: () =>
      apiFetch<{ data: UserDto[]; pagination: PaginationMeta }>(
        `/users?propertyId=${ticket?.propertyId}&role=STAFF&isActive=true&limit=100`,
      ),
    enabled: user?.role === ROLES.MANAGER && Boolean(ticket?.propertyId),
  });

  const assignMutation = useMutation({
    mutationFn: (payload: { assignedTo: string; note?: string }) =>
      apiFetch<{ data: { ticket: TicketDto } }>(`/tickets/${id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setAssignNote('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['ticket', id] });
      void queryClient.invalidateQueries({ queryKey: ['tickets'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Failed to assign ticket');
    },
  });

  const statusMutation = useMutation({
    mutationFn: (payload: { status: 'IN_PROGRESS' | 'COMPLETED'; note?: string }) =>
      apiFetch<{ data: { ticket: TicketDto } }>(`/tickets/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setStatusNote('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['ticket', id] });
      void queryClient.invalidateQueries({ queryKey: ['tickets'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Failed to update status');
    },
  });

  if (ticketQuery.isLoading) {
    return <p className="text-sm text-zinc-400">Loading ticket...</p>;
  }

  if (ticketQuery.isError || !ticket) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-red-300">Unable to load ticket.</p>
        <Link to="/maintenance" className="text-sm text-amber-300 underline">
          Back to maintenance
        </Link>
      </div>
    );
  }

  const nextStatus =
    ticket.status === TICKET_STATUS.PENDING
      ? TICKET_STATUS.IN_PROGRESS
      : ticket.status === TICKET_STATUS.IN_PROGRESS
        ? TICKET_STATUS.COMPLETED
        : null;

  const canUpdateStatus =
    nextStatus !== null &&
    (user?.role === ROLES.MANAGER || (user?.role === ROLES.STAFF && ticket.assignedTo === user.id));

  function handleAssign(e: FormEvent) {
    e.preventDefault();
    if (!selectedStaff) return;
    assignMutation.mutate({ assignedTo: selectedStaff, note: assignNote || undefined });
  }

  return (
    <div className="reveal-up space-y-6">
      <div>
        <Link to="/maintenance" className="text-xs font-medium text-amber-300 underline">
          Back to Maintenance
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold text-zinc-50 [text-wrap:balance]">{ticket.title}</h1>
          <StatusBadge status={ticket.status} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-xs text-zinc-400">
          <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-200">
            {ticket.category}
          </span>
          <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-200">
            {ticket.priority}
          </span>
          <span>Created {new Date(ticket.createdAt).toLocaleString()}</span>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-red-900/70 bg-red-950/60 px-3 py-2 text-sm text-red-200"
        >
          {actionError}
        </div>
      )}

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
        <h2 className="text-sm font-semibold text-zinc-50">Description</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300">{ticket.description}</p>

        {ticket.photos.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Photos</h3>
            <div className="mt-2 flex flex-wrap gap-3">
              {ticket.photos.map((photo, idx) => (
                <a
                  key={photo.publicId}
                  href={photo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block overflow-hidden rounded-lg border border-zinc-700"
                >
                  <img
                    src={photo.url}
                    alt={`Issue attachment ${idx + 1}`}
                    className="h-28 w-28 object-cover"
                  />
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      {(user?.role === ROLES.MANAGER || canUpdateStatus) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {user?.role === ROLES.MANAGER && (
            <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
              <h2 className="text-sm font-semibold text-zinc-50">Assign Staff</h2>
              <form onSubmit={handleAssign} className="mt-3 space-y-3">
                <select
                  aria-label="Select staff member"
                  required
                  value={selectedStaff}
                  onChange={(e) => setSelectedStaff(e.target.value)}
                  className="block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
                >
                  <option value="">Choose staff...</option>
                  {(staffQuery.data?.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.email})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Assignment note (optional)"
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  className="block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
                />
                <button
                  type="submit"
                  disabled={assignMutation.isPending}
                  className="rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-200 disabled:opacity-50"
                >
                  {assignMutation.isPending ? 'Assigning...' : 'Assign'}
                </button>
              </form>
            </section>
          )}

          {canUpdateStatus && nextStatus && (
            <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
              <h2 className="text-sm font-semibold text-zinc-50">Update Status</h2>
              <div className="mt-3 space-y-3">
                <input
                  type="text"
                  placeholder="Status note (optional)"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  className="block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
                />
                <button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({
                      status: nextStatus,
                      note: statusNote || undefined,
                    })
                  }
                  className="rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-200 disabled:opacity-50"
                >
                  {nextStatus === TICKET_STATUS.IN_PROGRESS ? 'Mark In Progress' : 'Mark Completed'}
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      <section className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5">
        <h2 className="text-sm font-semibold text-zinc-50">Activity History</h2>
        <ol className="mt-3 space-y-3">
          {ticket.history.map((entry, idx) => (
            <li key={idx} className="border-l-2 border-zinc-700 pl-3 text-xs text-zinc-300">
              <div className="font-medium text-zinc-100">
                {entry.action === 'CREATED' && 'Ticket created'}
                {entry.action === 'ASSIGNED' && 'Assigned to staff'}
                {entry.action === 'STATUS_CHANGED' &&
                  `Status changed: ${entry.fromStatus} -> ${entry.toStatus}`}
              </div>
              {entry.note && <p className="mt-0.5 text-zinc-400">{entry.note}</p>}
              <div className="mt-0.5 text-zinc-500">
                {entry.actorRole} · {new Date(entry.timestamp).toLocaleString()}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
