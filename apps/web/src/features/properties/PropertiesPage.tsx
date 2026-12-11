import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPropertySchema, type PaginationMeta, type PropertyDto } from '@property-ops/shared';
import { ApiClientError, apiFetch } from '../../api/client.js';

export function PropertiesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['properties'],
    queryFn: () =>
      apiFetch<{ data: PropertyDto[]; pagination: PaginationMeta }>('/properties?page=1&limit=50'),
  });

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; address: string; timezone: string }) =>
      apiFetch<{ data: { property: PropertyDto } }>('/properties', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setName('');
      setAddress('');
      setTimezone('UTC');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['properties'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Failed to create property');
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = createPropertySchema.safeParse({ name, address, timezone });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid property details');
      return;
    }
    createMutation.mutate(parsed.data);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Properties</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your residential communities, units, and team/tenant invitations.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Add Property</h2>
        {formError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="prop-name" className="block text-sm font-medium text-slate-700">
              Name
            </label>
            <input
              id="prop-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prop-address" className="block text-sm font-medium text-slate-700">
              Address
            </label>
            <input
              id="prop-address"
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prop-tz" className="block text-sm font-medium text-slate-700">
              Time Zone (IANA)
            </label>
            <input
              id="prop-tz"
              type="text"
              required
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="America/New_York"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Property'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Your Properties</h2>
        {isLoading && <p className="mt-3 text-sm text-slate-500">Loading properties...</p>}
        {isError && (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-red-600">
              {error instanceof Error ? error.message : 'Failed to load properties'}
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium"
            >
              Retry
            </button>
          </div>
        )}
        {data && data.data.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">
            No properties yet. Add your first property above.
          </p>
        )}
        {data && data.data.length > 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.data.map((prop) => (
              <Link
                key={prop.id}
                to={`/properties/${prop.id}`}
                className="block rounded-lg border border-slate-200 p-4 hover:border-slate-400"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{prop.name}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                    {prop.timezone}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{prop.address}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
