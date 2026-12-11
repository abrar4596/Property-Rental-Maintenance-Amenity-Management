import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BOOKING_STATUS,
  ROLES,
  createAmenitySchema,
  type AmenityAvailabilityDto,
  type AmenityDto,
  type BookingDto,
  type PaginationMeta,
  type PropertyDto,
} from '@property-ops/shared';
import { ApiClientError, apiFetch } from '../../api/client.js';
import { useAuth } from '../auth/AuthContext.js';

function formatSlotTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso));
}

export function AmenitiesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const today = new Date().toISOString().slice(0, 10);
  const [selectedPropertyId, setSelectedPropertyId] = useState(user?.propertyId ?? '');
  const [selectedAmenityId, setSelectedAmenityId] = useState('');
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedSlotStart, setSelectedSlotStart] = useState('');
  const [selectedSlotEnd, setSelectedSlotEnd] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  // Manager create amenity form
  const [amenityName, setAmenityName] = useState('');
  const [openTime, setOpenTime] = useState('08:00');
  const [closeTime, setCloseTime] = useState('20:00');
  const [slotDurationMinutes, setSlotDurationMinutes] = useState(60);

  const propertiesQuery = useQuery({
    queryKey: ['properties'],
    queryFn: () =>
      apiFetch<{ data: PropertyDto[]; pagination: PaginationMeta }>('/properties?page=1&limit=50'),
  });

  const activePropertyId =
    selectedPropertyId || propertiesQuery.data?.data[0]?.id || user?.propertyId || '';

  const amenitiesQuery = useQuery({
    queryKey: ['amenities', activePropertyId],
    queryFn: () =>
      apiFetch<{ data: AmenityDto[]; pagination: PaginationMeta }>(
        `/properties/${activePropertyId}/amenities?isActive=true&limit=50`,
      ),
    enabled: Boolean(activePropertyId),
  });

  const activeAmenityId = selectedAmenityId || amenitiesQuery.data?.data[0]?.id || '';

  const availabilityQuery = useQuery({
    queryKey: ['availability', activeAmenityId, selectedDate],
    queryFn: () =>
      apiFetch<{ data: AmenityAvailabilityDto }>(
        `/amenities/${activeAmenityId}/availability?date=${selectedDate}`,
      ),
    enabled: Boolean(activeAmenityId && selectedDate),
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const bookingsQuery = useQuery({
    queryKey: ['bookings', activePropertyId],
    queryFn: () =>
      apiFetch<{ data: BookingDto[]; pagination: PaginationMeta }>('/bookings?page=1&limit=20'),
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const createAmenityMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      openTime: string;
      closeTime: string;
      slotDurationMinutes: number;
    }) =>
      apiFetch(`/properties/${activePropertyId}/amenities`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setAmenityName('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['amenities', activePropertyId] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Failed to create amenity');
    },
  });

  const bookMutation = useMutation({
    mutationFn: (payload: { amenityId: string; startTime: string; endTime: string }) =>
      apiFetch('/bookings', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setSelectedSlotStart('');
      setSelectedSlotEnd('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['availability'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Booking failed');
      void queryClient.invalidateQueries({ queryKey: ['availability'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) =>
      apiFetch(`/bookings/${bookingId}/cancel`, { method: 'PATCH' }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['availability'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Cancel failed');
    },
  });

  function handleCreateAmenity(e: FormEvent) {
    e.preventDefault();
    setActionError(null);
    const parsed = createAmenitySchema.safeParse({
      name: amenityName,
      openTime,
      closeTime,
      slotDurationMinutes,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Invalid amenity configuration');
      return;
    }
    createAmenityMutation.mutate(parsed.data);
  }

  const properties = propertiesQuery.data?.data ?? [];
  const amenities = amenitiesQuery.data?.data ?? [];
  const availability = availabilityQuery.data?.data;
  const bookings = bookingsQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Amenities &amp; Bookings</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Slot availability refreshes every 20s in the property&apos;s local time zone.
          </p>
        </div>

        {user?.role === ROLES.MANAGER && properties.length > 1 && (
          <select
            aria-label="Select property"
            value={activePropertyId}
            onChange={(e) => {
              setSelectedPropertyId(e.target.value);
              setSelectedAmenityId('');
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          >
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {actionError}
        </div>
      )}

      {user?.role === ROLES.MANAGER && activePropertyId && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Add Amenity</h2>
          <form onSubmit={handleCreateAmenity} className="mt-3 grid gap-3 sm:grid-cols-4">
            <input
              type="text"
              aria-label="Amenity name"
              placeholder="Name (e.g. Clubhouse)"
              required
              value={amenityName}
              onChange={(e) => setAmenityName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="time"
              aria-label="Open time"
              required
              value={openTime}
              onChange={(e) => setOpenTime(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="time"
              aria-label="Close time"
              required
              value={closeTime}
              onChange={(e) => setCloseTime(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="number"
                aria-label="Slot duration minutes"
                min={15}
                max={240}
                step={15}
                value={slotDurationMinutes}
                onChange={(e) => setSlotDurationMinutes(Number(e.target.value))}
                className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                disabled={createAmenityMutation.isPending}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-medium text-white"
              >
                Add
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">Check Availability</h2>

        {amenitiesQuery.isLoading && <p className="mt-3 text-sm text-slate-500">Loading...</p>}
        {!amenitiesQuery.isLoading && amenities.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">No amenities configured for this property.</p>
        )}

        {amenities.length > 0 && (
          <div className="mt-3 space-y-4">
            <div className="flex flex-wrap gap-3">
              <select
                aria-label="Select amenity"
                value={activeAmenityId}
                onChange={(e) => {
                  setSelectedAmenityId(e.target.value);
                  setSelectedSlotStart('');
                  setSelectedSlotEnd('');
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                {amenities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.openTime}–{a.closeTime}, {a.slotDurationMinutes}m)
                  </option>
                ))}
              </select>

              <input
                type="date"
                aria-label="Select date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setSelectedSlotStart('');
                  setSelectedSlotEnd('');
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            {availabilityQuery.isLoading && (
              <p className="text-sm text-slate-500">Loading slots...</p>
            )}

            {availability && (
              <div>
                <p className="mb-2 text-xs text-slate-500">Time zone: {availability.timezone}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {availability.slots.map((slot) => {
                    const isSelected = selectedSlotStart === slot.slotStart;
                    return (
                      <button
                        key={slot.slotStart}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => {
                          setSelectedSlotStart(slot.slotStart);
                          setSelectedSlotEnd(slot.slotEnd);
                        }}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                          !slot.available
                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                            : isSelected
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-300 bg-white text-slate-800 hover:border-slate-500'
                        }`}
                      >
                        {formatSlotTime(slot.slotStart, availability.timezone)} –{' '}
                        {formatSlotTime(slot.slotEnd, availability.timezone)}
                        <span className="block text-[10px]">
                          {slot.available ? 'Available' : 'Unavailable'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {selectedSlotStart && selectedSlotEnd && (
                  <div className="mt-4">
                    <button
                      type="button"
                      disabled={bookMutation.isPending}
                      onClick={() =>
                        bookMutation.mutate({
                          amenityId: activeAmenityId,
                          startTime: selectedSlotStart,
                          endTime: selectedSlotEnd,
                        })
                      }
                      className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {bookMutation.isPending ? 'Booking...' : 'Confirm Booking'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          {user?.role === ROLES.MANAGER ? 'Property Bookings' : 'My Bookings'}
        </h2>
        {bookingsQuery.isLoading && <p className="mt-3 text-sm text-slate-500">Loading...</p>}
        {!bookingsQuery.isLoading && bookings.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">No bookings yet.</p>
        )}
        {bookings.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100">
            {bookings.map((b) => {
              const isFuture = new Date(b.startTime).getTime() > Date.now();
              return (
                <li
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div>
                    <div className="font-medium text-slate-900">
                      {new Date(b.startTime).toLocaleString()} –{' '}
                      {new Date(b.endTime).toLocaleTimeString()}
                    </div>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        b.status === BOOKING_STATUS.CONFIRMED
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  {b.status === BOOKING_STATUS.CONFIRMED && isFuture && (
                    <button
                      type="button"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(b.id)}
                      className="rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
