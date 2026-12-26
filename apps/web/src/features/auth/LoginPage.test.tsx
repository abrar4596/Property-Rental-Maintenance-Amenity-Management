import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthContext.js';
import { LoginPage } from './LoginPage.js';
import { ProtectedRoute } from '../../routes/ProtectedRoute.js';

function unauthorizedResponse() {
  return {
    ok: false,
    status: 401,
    json: async () => ({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } }),
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('LoginPage', () => {
  it('shows invalid credentials from the server and allows another attempt', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/login')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          json: async () => ({
            error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' },
          }),
        });
      }
      return Promise.resolve(unauthorizedResponse());
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('keeps authorization failures distinct from service outages', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/login')) {
        return Promise.resolve({
          ok: false,
          status: 403,
          json: async () => ({
            error: { code: 'FORBIDDEN', message: 'An invitation is required to sign in' },
          }),
        });
      }
      return Promise.resolve(unauthorizedResponse());
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An invitation is required to sign in',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('temporarily unavailable');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('shows an actionable message for a network failure and resets submitting state', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to connect to the sign-in service. Check your connection and try again.',
    );
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('treats a proxy 503 as an outage without exposing proxy details', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/login')) {
        return Promise.resolve({
          ok: false,
          status: 503,
          json: async () => ({
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'API is unavailable. Start apps/api and ensure MongoDB is running.',
            },
          }),
        });
      }
      return Promise.resolve(unauthorizedResponse());
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sign-in is temporarily unavailable. Please try again later.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('Start apps/api');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('explains server-side validation failures without exposing response details', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/login')) {
        return Promise.resolve({
          ok: false,
          status: 400,
          json: async () => ({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Validation failed',
              details: { password: 'internal validation detail' },
            },
          }),
        });
      }
      return Promise.resolve(unauthorizedResponse());
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please check your sign-in details and try again.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('internal validation detail');
  });

  it('does not expose server details for unexpected sign-in failures', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/login')) {
        return Promise.resolve({
          ok: false,
          status: 500,
          json: async () => ({
            error: {
              code: 'INTERNAL_ERROR',
              message: 'Database password=private-secret; stack trace omitted',
            },
          }),
        });
      }
      return Promise.resolve(unauthorizedResponse());
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sign-in is temporarily unavailable. Please try again later.',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('private-secret');
  });

  it('creates an account without a query token and navigates to the home route', async () => {
    let resolveInitialMe: (response: Response) => void = () => undefined;
    const initialMe = new Promise<Response>((resolve) => {
      resolveInitialMe = resolve;
    });
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/me')) return initialMe;
      if (String(input).endsWith('/auth/register')) {
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              user: {
                id: 'tenant-1',
                email: 'tenant@example.com',
                name: 'tenant',
                role: 'TENANT',
                isActive: true,
                createdAt: new Date().toISOString(),
              },
            },
          }),
        });
      }
      return Promise.resolve(unauthorizedResponse());
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<p>Home route</p>} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Create your account' }));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Create password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show password' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Show confirm password' })).toHaveAttribute(
      'type',
      'button',
    );

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'Tenant@Example.com' },
    });
    fireEvent.change(screen.getByLabelText('Create password'), {
      target: { value: 'TenantPass123!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'TenantPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Home route')).toBeInTheDocument();
    resolveInitialMe(unauthorizedResponse() as Response);
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/auth/refresh'))).toBe(
        true,
      );
    });
    expect(screen.getByText('Home route')).toBeInTheDocument();
    await waitFor(() => {
      const registrationCall = fetchMock.mock.calls.find(([input]) =>
        String(input).endsWith('/auth/register'),
      );
      expect(registrationCall).toBeDefined();
      const body = JSON.parse(String(registrationCall?.[1]?.body)) as Record<string, unknown>;
      expect(body).toEqual({
        email: 'tenant@example.com',
        password: 'TenantPass123!',
        confirmPassword: 'TenantPass123!',
      });
    });
  });

  it('passes an invite token to the registration endpoint when one is present', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (String(input).endsWith('/auth/register')) {
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              user: {
                id: 'invited-1',
                email: 'staff@example.com',
                name: 'staff',
                role: 'STAFF',
                isActive: true,
                createdAt: new Date().toISOString(),
              },
            },
          }),
        });
      }
      return Promise.resolve(unauthorizedResponse());
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/login?token=invite-token']}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Create your account' }));
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'staff@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Create password'), {
      target: { value: 'StaffPass123!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'StaffPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      const registrationCall = fetchMock.mock.calls.find(([input]) =>
        String(input).endsWith('/auth/register'),
      );
      expect(registrationCall).toBeDefined();
      const body = JSON.parse(String(registrationCall?.[1]?.body)) as Record<string, unknown>;
      expect(body.token).toBe('invite-token');
    });
  });

  it('navigates back to the home route from the top-left back button', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(unauthorizedResponse()));

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>Landing Route</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    const backBtn = screen.getByRole('button', { name: 'Go back' });
    expect(backBtn).toBeInTheDocument();
    fireEvent.click(backBtn);

    expect(await screen.findByText('Landing Route')).toBeInTheDocument();
  });
});
