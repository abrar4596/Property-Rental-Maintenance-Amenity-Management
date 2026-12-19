import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ROLES,
  createInviteSchema,
  createUnitSchema,
  linkTenantSchema,
  type PaginationMeta,
  type PropertyDto,
  type UnitDto,
  type UserDto,
} from '@property-ops/shared';
import { ApiClientError, apiFetch } from '../../api/client.js';

export function PropertyDetailPage() {
  const { id: propertyId = '' } = useParams();
  const queryClient = useQueryClient();

  const [unitNumber, setUnitNumber] = useState('');
  const [floor, setFloor] = useState('');
  const [unitError, setUnitError] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'TENANT' | 'STAFF'>('TENANT');
  const [inviteUnitId, setInviteUnitId] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantUnitId, setTenantUnitId] = useState('');
  const [linkTenantError, setLinkTenantError] = useState<string | null>(null);
  const [linkedTenantMessage, setLinkedTenantMessage] = useState<string | null>(null);

  const propertyQuery = useQuery({
    queryKey: ['property', propertyId],
    queryFn: () => apiFetch<{ data: { property: PropertyDto } }>(`/properties/${propertyId}`),
    enabled: Boolean(propertyId),
  });

  const unitsQuery = useQuery({
    queryKey: ['units', propertyId],
    queryFn: () =>
      apiFetch<{ data: UnitDto[]; pagination: PaginationMeta }>(
        `/properties/${propertyId}/units?page=1&limit=100`,
      ),
    enabled: Boolean(propertyId),
  });

  const usersQuery = useQuery({
    queryKey: ['users', propertyId],
    queryFn: () =>
      apiFetch<{ data: UserDto[]; pagination: PaginationMeta }>(
        `/users?propertyId=${propertyId}&page=1&limit=100`,
      ),
    enabled: Boolean(propertyId),
  });

  const addUnitMutation = useMutation({
    mutationFn: (payload: { unitNumber: string; floor?: string }) =>
      apiFetch(`/properties/${propertyId}/units`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setUnitNumber('');
      setFloor('');
      setUnitError(null);
      void queryClient.invalidateQueries({ queryKey: ['units', propertyId] });
    },
    onError: (err) => {
      setUnitError(err instanceof ApiClientError ? err.message : 'Failed to add unit');
    },
  });

  const inviteMutation = useMutation({
    mutationFn: (payload: {
      email: string;
      role: 'TENANT' | 'STAFF';
      propertyId: string;
      unitId?: string;
    }) =>
      apiFetch<{ data: { inviteUrl: string } }>('/auth/invites', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setInviteEmail('');
      setInviteError(null);
      setLastInviteUrl(res.data.inviteUrl);
    },
    onError: (err) => {
      setInviteError(err instanceof ApiClientError ? err.message : 'Failed to send invite');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      apiFetch(`/users/${userId}/${isActive ? 'deactivate' : 'reactivate'}`, {
        method: 'PATCH',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users', propertyId] });
      void queryClient.invalidateQueries({ queryKey: ['units', propertyId] });
    },
  });

  const linkTenantMutation = useMutation({
    mutationFn: (payload: { email: string; propertyId: string; unitId: string }) =>
      apiFetch('/users/link-tenant', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setTenantEmail('');
      setTenantUnitId('');
      setLinkTenantError(null);
      setLinkedTenantMessage('Tenant account linked to this property.');
      void queryClient.invalidateQueries({ queryKey: ['users', propertyId] });
      void queryClient.invalidateQueries({ queryKey: ['units', propertyId] });
    },
    onError: (err) => {
      setLinkedTenantMessage(null);
      setLinkTenantError(err instanceof ApiClientError ? err.message : 'Failed to link tenant');
    },
  });

  function handleAddUnit(e: FormEvent) {
    e.preventDefault();
    setUnitError(null);
    const parsed = createUnitSchema.safeParse({ unitNumber, floor: floor || undefined });
    if (!parsed.success) {
      setUnitError(parsed.error.issues[0]?.message ?? 'Invalid unit');
      return;
    }
    addUnitMutation.mutate(parsed.data);
  }

  function handleInvite(e: FormEvent) {
    e.preventDefault();
    setInviteError(null);
    setLastInviteUrl(null);
    const parsed = createInviteSchema.safeParse({
      email: inviteEmail,
      role: inviteRole,
      propertyId,
      unitId: inviteRole === ROLES.TENANT ? inviteUnitId : undefined,
    });
    if (!parsed.success) {
      setInviteError(parsed.error.issues[0]?.message ?? 'Invalid invite');
      return;
    }
    inviteMutation.mutate({
      email: parsed.data.email,
      role: inviteRole,
      propertyId,
      unitId: parsed.data.unitId,
    });
  }

  function handleLinkTenant(e: FormEvent) {
    e.preventDefault();
    setLinkTenantError(null);
    setLinkedTenantMessage(null);
    const parsed = linkTenantSchema.safeParse({
      email: tenantEmail,
      propertyId,
      unitId: tenantUnitId,
    });
    if (!parsed.success) {
      setLinkTenantError(parsed.error.issues[0]?.message ?? 'Invalid tenant details');
      return;
    }
    linkTenantMutation.mutate(parsed.data);
  }

  if (propertyQuery.isLoading) {
    return <p className="text-sm text-slate-600">Loading property...</p>;
  }

  if (propertyQuery.isError || !propertyQuery.data) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-red-600">Unable to load property.</p>
        <Link to="/properties" className="text-sm underline">
          Back to properties
        </Link>
      </div>
    );
  }

  const property = propertyQuery.data.data.property;
  const units = unitsQuery.data?.data ?? [];
  const users = usersQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Link to="/properties" className="text-xs font-medium text-slate-500 underline">
            Properties
          </Link>
          <h1 className="mt-1 text-xl font-semibold text-slate-900">{property.name}</h1>
          <p className="text-sm text-slate-600">
            {property.address} · {property.timezone}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Units ({units.length})</h2>
          {unitError && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {unitError}
            </p>
          )}
          <form onSubmit={handleAddUnit} className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              aria-label="Unit number"
              placeholder="Unit (e.g. A-101)"
              required
              value={unitNumber}
              onChange={(e) => setUnitNumber(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="text"
              aria-label="Floor"
              placeholder="Floor (optional)"
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              disabled={addUnitMutation.isPending}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white"
            >
              Add Unit
            </button>
          </form>

          <ul className="mt-4 divide-y divide-slate-100">
            {units.map((u) => (
              <li key={u.id} className="flex items-center justify-between py-2 text-sm">
                <span>
                  <strong>{u.unitNumber}</strong>
                  {u.floor ? ` (Floor ${u.floor})` : ''}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    u.occupied ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {u.occupied ? 'Occupied' : 'Vacant'}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Invite Tenant or Staff</h2>
          {inviteError && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {inviteError}
            </p>
          )}
          {lastInviteUrl && (
            <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              Invite link created: <code className="break-all font-mono">{lastInviteUrl}</code>
            </div>
          )}
          <form onSubmit={handleInvite} className="mt-3 space-y-3">
            <div>
              <label htmlFor="inv-email" className="block text-xs font-medium text-slate-700">
                Email
              </label>
              <input
                id="inv-email"
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="inv-role" className="block text-xs font-medium text-slate-700">
                  Role
                </label>
                <select
                  id="inv-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'TENANT' | 'STAFF')}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="TENANT">TENANT</option>
                  <option value="STAFF">STAFF</option>
                </select>
              </div>
              {inviteRole === 'TENANT' && (
                <div>
                  <label htmlFor="inv-unit" className="block text-xs font-medium text-slate-700">
                    Unit
                  </label>
                  <select
                    id="inv-unit"
                    required
                    value={inviteUnitId}
                    onChange={(e) => setInviteUnitId(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  >
                    <option value="">Select unit...</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.unitNumber}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={inviteMutation.isPending}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            >
              Send Invite
            </button>
          </form>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Link a registered tenant</h2>
        <p className="mt-1 text-sm text-slate-600">
          Enter the email used to register and select the tenant's unit.
        </p>
        {linkTenantError && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {linkTenantError}
          </p>
        )}
        {linkedTenantMessage && (
          <p role="status" className="mt-2 text-sm text-emerald-700">
            {linkedTenantMessage}
          </p>
        )}
        <form onSubmit={handleLinkTenant} className="mt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-52 flex-1">
            <label
              htmlFor="registered-tenant-email"
              className="block text-xs font-medium text-slate-700"
            >
              Tenant email
            </label>
            <input
              id="registered-tenant-email"
              type="email"
              required
              value={tenantEmail}
              onChange={(e) => setTenantEmail(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="min-w-40 flex-1">
            <label
              htmlFor="registered-tenant-unit"
              className="block text-xs font-medium text-slate-700"
            >
              Unit
            </label>
            <select
              id="registered-tenant-unit"
              required
              value={tenantUnitId}
              onChange={(e) => setTenantUnitId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            >
              <option value="">Select unit...</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.unitNumber}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={linkTenantMutation.isPending}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {linkTenantMutation.isPending ? 'Linking...' : 'Link tenant'}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Members ({users.length})</h2>
        {users.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No tenants or staff in this property yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {users.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium text-slate-900">{u.name}</span>{' '}
                  <span className="text-slate-500">({u.email})</span>
                  <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
                    {u.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    toggleActiveMutation.mutate({ userId: u.id, isActive: u.isActive })
                  }
                  className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {u.isActive ? 'Deactivate' : 'Reactivate'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
