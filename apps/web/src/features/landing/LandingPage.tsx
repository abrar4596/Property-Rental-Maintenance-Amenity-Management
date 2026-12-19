import { Link } from 'react-router-dom';

const capabilities = [
  {
    title: 'Track maintenance',
    description:
      'Submit an issue, follow its progress, and see updates from the team in one place.',
  },
  {
    title: 'Schedule amenities',
    description: 'Find available time slots and reserve shared spaces without booking conflicts.',
  },
  {
    title: 'Work with the right access',
    description:
      'Tenants, property managers, and maintenance staff each get workflows suited to their role.',
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="text-base font-semibold tracking-tight">
            Property Ops
          </Link>
          <Link
            to="/login"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Sign in
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-600">
              A simpler property portal
            </p>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-950 sm:text-6xl">
              Property care, all in one place.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600">
              Keep maintenance requests moving and shared amenities easy to book with a clear,
              coordinated portal for residents and property teams.
            </p>
            <Link
              to="/login"
              className="mt-8 inline-flex rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Sign in
            </Link>
          </div>

          <div className="mt-16 grid gap-4 md:grid-cols-3">
            {capabilities.map((capability) => (
              <article
                key={capability.title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <h2 className="text-base font-semibold">{capability.title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{capability.description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
