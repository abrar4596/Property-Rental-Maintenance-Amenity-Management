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
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-md focus:bg-slate-900 focus:px-3 focus:py-1.5 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <Link to="/" className="text-base font-semibold tracking-tight text-slate-900">
              Property Ops
            </Link>
            <nav aria-label="Primary" className="hidden gap-4 sm:flex">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `text-sm font-medium ${
                      isActive ? 'text-slate-900 underline underline-offset-4' : 'text-slate-600'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-600 sm:inline">
              {user?.name} ({user?.role})
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign out
            </button>
          </div>
        </div>

        <nav
          aria-label="Mobile"
          className="flex gap-2 overflow-x-auto border-t border-slate-100 px-4 py-2 sm:hidden"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                  isActive ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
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
