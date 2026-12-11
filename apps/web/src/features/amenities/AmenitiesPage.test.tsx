import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext.js';
import { AmenitiesPage } from './AmenitiesPage.js';

describe('AmenitiesPage', () => {
  it('renders amenity availability slots in the property timezone', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              user: {
                id: 'u1',
                email: 't@example.com',
                name: 'Tenant',
                role: 'TENANT',
                propertyId: 'p1',
                unitId: 'unit1',
                isActive: true,
                createdAt: new Date().toISOString(),
              },
            },
          }),
        };
      }
      if (url.includes('/properties?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                id: 'p1',
                name: 'Oakwood',
                address: '1 Main',
                timezone: 'UTC',
                managerId: 'm1',
                isActive: true,
                createdAt: new Date().toISOString(),
              },
            ],
            pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
          }),
        };
      }
      if (url.includes('/amenities?')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                id: 'a1',
                propertyId: 'p1',
                name: 'Clubhouse',
                openTime: '09:00',
                closeTime: '11:00',
                slotDurationMinutes: 60,
                maxSlotsPerBooking: 2,
                advanceBookingDays: 14,
                isActive: true,
                createdAt: new Date().toISOString(),
              },
            ],
            pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
          }),
        };
      }
      if (url.includes('/availability')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              date: '2026-12-10',
              timezone: 'UTC',
              slots: [
                {
                  slotStart: '2026-12-10T09:00:00.000Z',
                  slotEnd: '2026-12-10T10:00:00.000Z',
                  available: true,
                },
              ],
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
        }),
      };
    });

    vi.stubGlobal('fetch', fetchMock);
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthProvider>
            <AmenitiesPage />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Available')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
