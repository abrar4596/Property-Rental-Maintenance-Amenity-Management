import { useEffect, useRef, useState, type FormEvent, type SVGProps } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { loginSchema, registerSchema, type UserDto } from '@property-ops/shared';
import { ApiClientError, ApiNetworkError, apiFetch } from '../../api/client.js';
import { useAuth } from './AuthContext.js';

function getReturnTo(state: unknown): string {
  if (!state || typeof state !== 'object' || !('returnTo' in state)) return '/';

  const { returnTo } = state;
  if (
    typeof returnTo !== 'string' ||
    !returnTo.startsWith('/') ||
    returnTo.startsWith('//') ||
    returnTo.startsWith('/\\')
  ) {
    return '/';
  }

  return returnTo;
}

function getSignInErrorMessage(error: unknown, provider: 'password' | 'google'): string {
  if (error instanceof ApiNetworkError) {
    return 'Unable to connect to the sign-in service. Check your connection and try again.';
  }

  if (!(error instanceof ApiClientError)) {
    return 'Unable to sign in right now. Please try again.';
  }

  if (error.status === 400) {
    return 'Please check your sign-in details and try again.';
  }
  if (error.status === 401) {
    return provider === 'google'
      ? 'Google could not verify your sign-in. Please try again.'
      : 'Invalid email or password.';
  }
  if (error.status === 403) {
    // Surface the server message for invite-required and email-not-verified cases;
    // it is intentionally user-facing and leaks no internal detail.
    return error.message;
  }
  if (error.status === 409) {
    return 'Sign-in conflict — please try again.';
  }
  if (error.status === 429) {
    return 'Too many sign-in attempts. Wait a few minutes and try again.';
  }
  if (error.status >= 500) {
    return 'Sign-in is temporarily unavailable. Please try again later.';
  }

  return error.message;
}

function getRegistrationErrorMessage(error: unknown): string {
  if (error instanceof ApiNetworkError) {
    return 'Unable to connect to the registration service. Check your connection and try again.';
  }
  if (!(error instanceof ApiClientError)) {
    return 'Unable to create your account right now. Please try again.';
  }
  if (error.status === 400) return error.message;
  if (error.status === 403) return error.message;
  if (error.status === 409) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (error.status === 429) {
    return 'Too many registration attempts. Wait a few minutes and try again.';
  }
  if (error.status >= 500) {
    return 'Registration is temporarily unavailable. Please try again later.';
  }
  return error.message;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
          cancel: () => void;
        };
      };
    };
  }
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser } = useAuth();
  const [mode, setMode] = useState<'sign-in' | 'register'>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  // Tracks an in-flight Google sign-in so the form is disabled during the round-trip.
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const scriptRef = useRef<HTMLScriptElement | null>(null);

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  const returnTo = getReturnTo(location.state);
  const searchParams = new URLSearchParams(location.search);
  const inviteToken = searchParams.get('token') ?? searchParams.get('inviteToken') ?? undefined;

  // Combined busy state: disable every interactive element while either sign-in is in flight.
  const busy = submitting || googleLoading;

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    const initGoogle = () => {
      if (!window.google || !googleBtnRef.current) return;

      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          setError(null);
          setGoogleLoading(true);
          try {
            const res = await apiFetch<{ data: { user: UserDto } }>('/auth/google', {
              method: 'POST',
              body: JSON.stringify({ idToken: credential }),
            });
            setUser(res.data.user);
            navigate(returnTo, { replace: true });
          } catch (err) {
            setError(getSignInErrorMessage(err, 'google'));
          } finally {
            setGoogleLoading(false);
          }
        },
      });

      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: '100%',
      });
    };

    if (window.google) {
      initGoogle();
      return;
    }

    // Avoid adding duplicate scripts if the component remounts (e.g. in Strict Mode).
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existing) {
      existing.addEventListener('load', initGoogle, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    scriptRef.current = script;
    document.head.appendChild(script);

    return () => {
      // Cancel any pending One Tap prompt to avoid stale callbacks after navigation.
      window.google?.accounts.id.cancel();
    };
  }, [googleClientId, navigate, returnTo, setUser]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter a valid email and password');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ data: { user: UserDto } }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setUser(res.data.user);
      navigate(returnTo, { replace: true });
    } catch (err) {
      setError(getSignInErrorMessage(err, 'password'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegistration(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = registerSchema.safeParse({
      email,
      password,
      confirmPassword,
      ...(inviteToken ? { token: inviteToken } : {}),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check your account details');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ data: { user: UserDto } }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setUser(res.data.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(getRegistrationErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">Sign in to Property Ops</h1>
        <p className="mt-1 text-sm text-slate-600">Resident and operations portal.</p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setMode((current) => (current === 'sign-in' ? 'register' : 'sign-in'));
            setError(null);
          }}
          className="mt-4 text-sm font-medium text-slate-700 underline disabled:opacity-50"
        >
          {mode === 'sign-in' ? 'Create your account' : 'Back to sign in'}
        </button>

        {mode === 'sign-in' ? (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                disabled={busy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:opacity-50"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-slate-600 underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative mt-1">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  disabled={busy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 py-2 pl-3 pr-10 text-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:opacity-50"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  aria-controls="password"
                  disabled={busy}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-slate-900 rounded-r-lg disabled:opacity-50"
                >
                  {showPassword ? (
                    <EyeOffIcon aria-hidden="true" />
                  ) : (
                    <EyeIcon aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegistration} className="mt-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Create your account</h2>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                disabled={busy}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:opacity-50"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Create password
              </label>
              <div className="relative mt-1">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  disabled={busy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 py-2 pl-3 pr-10 text-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:opacity-50"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  aria-controls="password"
                  disabled={busy}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-slate-900 rounded-r-lg disabled:opacity-50"
                >
                  {showPassword ? (
                    <EyeOffIcon aria-hidden="true" />
                  ) : (
                    <EyeIcon aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-700">
                Confirm password
              </label>
              <div className="relative mt-1">
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  disabled={busy}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 py-2 pl-3 pr-10 text-sm focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 disabled:opacity-50"
                />
                <button
                  type="button"
                  aria-label={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                  aria-pressed={showConfirmPassword}
                  aria-controls="confirmPassword"
                  disabled={busy}
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-slate-900 rounded-r-lg disabled:opacity-50"
                >
                  {showConfirmPassword ? (
                    <EyeOffIcon aria-hidden="true" />
                  ) : (
                    <EyeIcon aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? 'Creating account...' : 'Create account'}
            </button>
            <p className="text-xs text-slate-500">
              New accounts start as tenants. Your property manager can link your account to a unit.
            </p>
          </form>
        )}

        {mode === 'sign-in' && googleClientId && (
          <div className="mt-5 border-t border-slate-200 pt-4">
            {/* The GSI renderButton targets this div. We overlay a loading indicator when
                a Google sign-in is in flight because the GSI button is uncontrolled. */}
            <div className="relative">
              <div
                ref={googleBtnRef}
                className={`flex justify-center transition-opacity ${googleLoading ? 'opacity-50 pointer-events-none' : ''}`}
                aria-busy={googleLoading}
              />
              {googleLoading && (
                <p className="mt-2 text-center text-xs text-slate-500" aria-live="polite">
                  Signing in with Google…
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function EyeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}
