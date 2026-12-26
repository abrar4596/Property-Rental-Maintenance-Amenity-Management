import { Link, NavLink, Outlet } from 'react-router-dom';
import { ROLES } from '@property-ops/shared';
import { useAuth } from '../features/auth/AuthContext.js';

export function AppShell() {
  const { user, logout } = useAuth();

  const navItems = [
    { to: '/', label: 'Dashboard' },
    { to: '/maintenance', label: 'Maintenance' },
    ...(user?.role !== ROLES.STAFF ? [{ to: '/amenities', label: 'Amenities' }] : []),
    ...(user?.role === ROLES.MANAGER ? [{ to: '/properties', label: 'Properties' }] : []),
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-amber-300 focus:px-3 focus:py-1.5 focus:text-xs focus:font-semibold focus:text-zinc-950"
      >
        Skip to main content
      </a>
      <header className="border-b border-zinc-800 bg-zinc-950">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <div className="w-44 overflow-hidden sm:w-52">
              <Link
                to="/"
                className="brand-pingpong inline-block whitespace-nowrap text-base font-semibold tracking-tight text-zinc-50 hover:[animation-play-state:paused] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 focus-visible:[animation-play-state:paused]"
              >
                Nivas Operations
              </Link>
            </div>
            <nav aria-label="Primary" className="hidden gap-4 sm:flex">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `text-sm font-medium transition-colors ${
                      isActive
                        ? 'text-amber-300 underline underline-offset-4'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-mono text-zinc-400 sm:inline">
              {user?.name} · {user?.role}
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:bg-zinc-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              Sign out
            </button>
          </div>
        </div>

        <nav
          aria-label="Mobile"
          className="flex gap-2 overflow-x-auto border-t border-zinc-800 px-4 py-2 sm:hidden"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                  isActive ? 'bg-amber-300 text-zinc-950' : 'bg-zinc-900 text-zinc-300'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-6xl px-4 py-6 focus:outline-none"
      >
        <Outlet />
      </main>
    </div>
  );
}
