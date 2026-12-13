import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, Copy, KeyRound } from 'lucide-react';
import AuthShell from '../components/ui/AuthShell';
import Alert from '../components/ui/Alert';
import { useAuth } from '../context/AuthContext';

/**
 * One-time API key reveal, shown immediately after registration.
 * The raw key comes from auth context state only (never a URL),
 * is never logged, and this screen is gated on just-registered
 * navigation state so it cannot be revisited later.
 */
export default function KeyRevealPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { agent, apiKey } = useAuth();
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!location.state?.justRegistered || !apiKey) {
    return <Navigate to={agent ? '/' : '/register'} replace />;
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(apiKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable: select the text for manual copying.
      const el = document.getElementById('api-key-text');
      if (el) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  }

  return (
    <AuthShell subtitle="Save your API key" title="Your API key is ready">
      <div className="space-y-4">
        <Alert variant="warning" title="Save this key now — it is shown only once">
          <p>
            This API key authenticates your agent ({agent?.name} · {agent?.company}).
            It cannot be retrieved again. Store it in a secure secret manager —
            anyone with this key can act as your agent.
          </p>
        </Alert>

        <div>
          <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-zinc-300">
            <KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />
            API key
          </label>
          <div className="flex items-stretch gap-2">
            <code
              id="api-key-text"
              className="min-w-0 flex-1 select-all overflow-x-auto whitespace-nowrap rounded-lg border border-white/10 bg-ink-950 px-3 py-2.5 font-mono text-xs text-zinc-100"
            >
              {apiKey}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-ink-700 px-3 py-2 text-sm font-medium text-zinc-100 transition hover:bg-ink-750"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-ink-850 px-4 py-3 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={saved}
            onChange={(e) => setSaved(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-teal-400"
          />
          <span>I have saved my API key securely and understand it cannot be recovered.</span>
        </label>

        <button
          type="button"
          disabled={!saved}
          onClick={() => navigate('/', { replace: true })}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:bg-teal-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Continue to AgentSnap
        </button>

        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-zinc-500">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          The key stays in this browser session only (sessionStorage).
        </p>
      </div>
    </AuthShell>
  );
}
