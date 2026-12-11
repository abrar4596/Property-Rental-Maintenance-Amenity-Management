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
    return <p className="text-sm text-slate-600">Loading ticket...</p>;
  }

  if (ticketQuery.isError || !ticket) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-red-600">Unable to load ticket.</p>
        <Link to="/maintenance" className="text-sm underline">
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
    <div className="space-y-6">
      <div>
        <Link to="/maintenance" className="text-xs font-medium text-slate-500 underline">
          Back to Maintenance
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold text-slate-900">{ticket.title}</h1>
          <StatusBadge status={ticket.status} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
          <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">{ticket.category}</span>
          <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">{ticket.priority}</span>
          <span>Created {new Date(ticket.createdAt).toLocaleString()}</span>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {actionError}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Description</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{ticket.description}</p>

        {ticket.photos.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Photos</h3>
            <div className="mt-2 flex flex-wrap gap-3">
              {ticket.photos.map((photo, idx) => (
                <a
                  key={photo.publicId}
                  href={photo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block overflow-hidden rounded-lg border border-slate-200"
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
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">Assign Staff</h2>
              <form onSubmit={handleAssign} className="mt-3 space-y-3">
                <select
                  aria-label="Select staff member"
                  required
                  value={selectedStaff}
                  onChange={(e) => setSelectedStaff(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={assignMutation.isPending}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {assignMutation.isPending ? 'Assigning...' : 'Assign'}
                </button>
              </form>
            </section>
          )}

          {canUpdateStatus && nextStatus && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">Update Status</h2>
              <div className="mt-3 space-y-3">
                <input
                  type="text"
                  placeholder="Status note (optional)"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {nextStatus === TICKET_STATUS.IN_PROGRESS ? 'Mark In Progress' : 'Mark Completed'}
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Activity History</h2>
        <ol className="mt-3 space-y-3">
          {ticket.history.map((entry, idx) => (
            <li key={idx} className="border-l-2 border-slate-200 pl-3 text-xs text-slate-700">
              <div className="font-medium text-slate-900">
                {entry.action === 'CREATED' && 'Ticket created'}
                {entry.action === 'ASSIGNED' && 'Assigned to staff'}
                {entry.action === 'STATUS_CHANGED' &&
                  `Status changed: ${entry.fromStatus} -> ${entry.toStatus}`}
              </div>
              {entry.note && <p className="mt-0.5 text-slate-600">{entry.note}</p>}
              <div className="mt-0.5 text-slate-400">
                {entry.actorRole} · {new Date(entry.timestamp).toLocaleString()}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
