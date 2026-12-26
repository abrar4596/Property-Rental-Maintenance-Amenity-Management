import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.js';

function LocationState() {
  const location = useLocation();
  return <div data-testid="location-state">{JSON.stringify(location.state)}</div>;
}

function unauthorizedResponse() {
  return {
    ok: false,
    status: 401,
    json: async () => ({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }),
  };
}

function renderApp(initialEntries: string[], showLocationState = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
        {showLocationState && <LocationState />}
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('shows a static public landing page for unauthenticated visitors without private data requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(unauthorizedResponse());
    vi.stubGlobal('fetch', fetchMock);

    renderApp(['/']);

    expect(
      await screen.findByRole('heading', {
        name: 'Maintenance tracking & amenity booking for residential societies.',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Operations Portal' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.getByText('Track maintenance')).toBeInTheDocument();
    expect(screen.getByText('Schedule amenities')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.every(
        ([url]) => !String(url).match(/\/(dashboard|tickets|properties|bookings)/),
      ),
    ).toBe(true);
  });

  it('waits for auth hydration before displaying the public landing page', async () => {
    let resolveAuth: ((response: ReturnType<typeof unauthorizedResponse>) => void) | undefined;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<ReturnType<typeof unauthorizedResponse>>((resolve) => {
            resolveAuth = resolve;
          }),
      )
      .mockResolvedValue(unauthorizedResponse());
    vi.stubGlobal('fetch', fetchMock);

    renderApp(['/']);

    expect(screen.getByText('Loading session...')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', {
        name: 'Maintenance tracking & amenity booking for residential societies.',
      }),
    ).not.toBeInTheDocument();

    await act(async () => {
      resolveAuth?.(unauthorizedResponse());
    });

    expect(
      await screen.findByRole('heading', {
        name: 'Maintenance tracking & amenity booking for residential societies.',
      }),
    ).toBeInTheDocument();
  });

  it('renders the authenticated dashboard at the root route', async () => {
    const user = {
      id: 'tenant-1',
      email: 'tenant@example.com',
      name: 'Tenant One',
      role: 'TENANT',
      propertyId: 'property-1',
      unitId: 'unit-1',
    };
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) {
        return {
          ok: true,
          json: async () => ({ data: { user } }),
        };
      }
      if (url.endsWith('/dashboard/tenant')) {
        return {
          ok: true,
          json: async () => ({
            data: { openTicketsCount: 0, recentTickets: [], upcomingBookings: [] },
          }),
        };
      }
      return unauthorizedResponse();
    });
    vi.stubGlobal('fetch', fetchMock);

    renderApp(['/']);

    expect(await screen.findByRole('heading', { name: 'Welcome, Tenant One' })).toBeInTheDocument();
    expect(await screen.findByText('Open Maintenance Tickets')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/dashboard/tenant'))).toBe(
      true,
    );
  });

  it('protects direct dashboard access and preserves the intended destination', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(unauthorizedResponse()));

    renderApp(['/dashboard?tab=overview'], true);

    expect(
      await screen.findByRole('heading', { name: 'Sign in to Nivas Operations' }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('location-state')).toHaveTextContent(
        JSON.stringify({ returnTo: '/dashboard?tab=overview' }),
      );
    });
  });
});
