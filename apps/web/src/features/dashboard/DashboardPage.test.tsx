import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext.js';
import { DashboardPage } from './DashboardPage.js';

describe('DashboardPage', () => {
  it('renders manager KPIs and empty amenity state cleanly', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              user: {
                id: 'm1',
                email: 'm@example.com',
                name: 'Manager',
                role: 'MANAGER',
                isActive: true,
                createdAt: new Date().toISOString(),
              },
            },
          }),
        };
      }
      if (url.includes('/properties')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [],
            pagination: { page: 1, limit: 50, total: 0, totalPages: 1 },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            ticketsByStatus: { PENDING: 1, IN_PROGRESS: 1, COMPLETED: 2 },
            completionRate: 0.5,
            avgResolutionHours: 10,
            occupancy: { occupiedUnits: 5, totalUnits: 10, rate: 0.5 },
            amenityUsage: [],
          },
        }),
      };
    });

    vi.stubGlobal('fetch', fetchMock);
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>
            <DashboardPage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Operations Dashboard')).toBeInTheDocument();
    expect(await screen.findByText('10h')).toBeInTheDocument();
    expect(screen.getByText('5 / 10 units')).toBeInTheDocument();
    expect(screen.getByText('No amenities configured.')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
