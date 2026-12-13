import { Link } from 'react-router-dom';
import { Clock3, LayoutDashboard } from 'lucide-react';

/**
 * Placeholder for dashboard sections that arrive in later phases.
 * Renders inside AppLayout; no feature logic lives here yet.
 */
export default function ComingSoonPage({ title, description }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-ink-800 p-8 text-center shadow-card">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-accent-dim/60 text-accent">
          <Clock3 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-5 text-lg font-semibold text-white">{title}</h2>
        <p className="mt-2 inline-block rounded-full border border-accent/30 bg-accent-dim/40 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-accent">
          Coming soon
        </p>
        <p className="mt-4 text-sm leading-relaxed text-zinc-400">{description}</p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:bg-ink-750"
        >
          <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
          Back to Overview
        </Link>
      </div>
    </div>
  );
}
