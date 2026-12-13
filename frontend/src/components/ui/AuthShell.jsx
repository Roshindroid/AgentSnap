import { Bot } from 'lucide-react';

/** Centered dark card shell shared by the auth pages. */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-900 px-4 py-10">
      <main className="w-full max-w-md rounded-2xl border border-white/10 bg-ink-800 p-8 shadow-card">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-dim/60 text-accent">
            <Bot className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">AgentSnap</h1>
            <p className="text-sm text-zinc-400">{subtitle}</p>
          </div>
        </div>
        <h2 className="mt-8 text-lg font-semibold text-white">{title}</h2>
        <div className="mt-4">{children}</div>
      </main>
    </div>
  );
}
