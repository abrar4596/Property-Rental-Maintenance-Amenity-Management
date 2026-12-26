import { Link } from 'react-router-dom';
import { RightSequenceVideoBackdrop } from '../../components/RightSequenceVideoBackdrop.js';

const verifiedMetrics = [
  { value: '20–150', label: 'Units per community' },
  { value: '3', label: 'Ticket states tracked' },
  { value: '0', label: 'Double-booked slots' },
  { value: '20s', label: 'Live status polling' },
] as const;

const capabilities = [
  {
    index: '01',
    title: 'Track maintenance',
    description:
      'Log unit repairs with photos, assign staff, and track Pending to Completed updates.',
    icon: (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        className="h-5 w-5 text-amber-300"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"
        />
      </svg>
    ),
  },
  {
    index: '02',
    title: 'Schedule amenities',
    description: 'Reserve shared spaces in the property time zone with transactional slot locking.',
    icon: (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        className="h-5 w-5 text-amber-300"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    ),
  },
  {
    index: '03',
    title: 'Role-scoped access',
    description: 'Invite-only access for tenants, managers, and staff with unit-level isolation.',
    icon: (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        className="h-5 w-5 text-amber-300"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 3 4 7v5c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V7l-8-4Z"
        />
      </svg>
    ),
  },
] as const;

export function LandingPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="relative z-20 border-b border-zinc-800 bg-zinc-950">
        <div className="mx-auto flex max-w-6xl items-center px-4 py-4 sm:px-6">
          <div className="w-44 overflow-hidden sm:w-52">
            <Link
              to="/"
              className="brand-pingpong inline-block whitespace-nowrap text-base font-semibold tracking-tight text-zinc-50 hover:[animation-play-state:paused] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 focus-visible:[animation-play-state:paused]"
            >
              Nivas Operations
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="relative z-10 lg:col-span-8">
              <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
                20–150 Unit Residential Communities
              </p>
              <h1 className="mt-4 text-4xl font-bold tracking-tight text-zinc-50 [text-wrap:balance] sm:text-5xl lg:text-6xl">
                Maintenance tracking &amp; amenity booking for residential societies.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-300 sm:text-lg">
                Replace scattered chats and spreadsheets with clear repair queues, conflict-free
                slot reservations, and live occupancy visibility.
              </p>

              <div className="mt-8 flex flex-col items-start gap-3">
                <Link
                  to="/login"
                  className="inline-flex rounded-lg bg-amber-300 px-6 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                >
                  Operations Portal
                </Link>
                <p className="text-xs text-zinc-400">
                  Invite-only onboarding for tenants, maintenance staff, and property managers.
                </p>
              </div>
            </div>

            <div className="lg:col-span-4">
              <RightSequenceVideoBackdrop />
            </div>
          </div>

          <div
            aria-label="Platform operational metrics"
            className="reveal-up mt-14 grid grid-cols-2 gap-4 border-y border-zinc-800 py-6 sm:grid-cols-4"
          >
            {verifiedMetrics.map((metric) => (
              <div key={metric.label}>
                <div className="text-2xl font-bold tracking-tight text-zinc-50 sm:text-3xl">
                  {metric.value}
                </div>
                <div className="mt-1 text-xs text-zinc-400">{metric.label}</div>
              </div>
            ))}
          </div>

          <div className="reveal-up mt-14 grid gap-4 md:grid-cols-3">
            {capabilities.map((capability) => (
              <article
                key={capability.title}
                className="relative rounded-xl border border-zinc-800 bg-zinc-900/80 p-6"
              >
                <div className="flex items-center justify-between">
                  {capability.icon}
                  <span className="text-xs font-mono text-zinc-500">{capability.index}</span>
                </div>
                <h2 className="mt-4 text-base font-semibold text-zinc-50">{capability.title}</h2>
                <p className="mt-2 text-sm leading-6 text-zinc-300">{capability.description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
