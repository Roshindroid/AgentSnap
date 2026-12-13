import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Loader2, LogIn } from 'lucide-react';
import AuthShell from '../components/ui/AuthShell';
import Alert from '../components/ui/Alert';
import { useAuth } from '../context/AuthContext';
import { getAuthToken, setAuthToken } from '../services/api';
import { fetchCurrentAgent } from '../services/agents';
import { sanitizeAgentProfile } from '../utils/storage';

/**
 * Reconnect with an existing API key.
 *
 * The backend database is the source of truth for identity. The
 * typed key is sent to `GET /agents/me/` as a Bearer credential;
 * the backend extracts its public key_id, verifies the complete
 * secret against the stored digest, and confirms the key and its
 * agent are both active before returning that agent's public
 * profile. That verified server profile — never anything read
 * from browser storage — is the identity restored here, so any
 * agent can reconnect in any browser session, and no stored or
 * edited sessionStorage entry can forge an identity.
 */
export default function ReconnectPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const sessionExpired = location.state?.reason === 'session-expired';

  const [candidate, setCandidate] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [validating, setValidating] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [alert, setAlert] = useState(null); // {variant, title, body}

  async function handleValidate(event) {
    event.preventDefault();
    setAlert(null);
    setFieldError('');

    const key = candidate.trim();
    if (!key) {
      setFieldError('Paste your API key to continue.');
      return;
    }

    const previousToken = getAuthToken();
    setValidating(true);
    setAuthToken(key);
    let serverAgent;
    try {
      serverAgent = await fetchCurrentAgent({ skipUnauthorizedHandling: true });
    } catch (error) {
      setAuthToken(previousToken);
      setValidating(false);
      if (error.status === 401) {
        setFieldError('This API key is invalid. Check the key and try again.');
      } else if (error.status === 403) {
        setAlert({
          variant: 'warning',
          title: 'Access denied',
          body: 'This key is valid, but the agent is inactive and cannot access AgentSnap. Contact an administrator to reactivate it.',
        });
      } else if (error.isNetworkError) {
        setAlert({
          variant: 'error',
          title: 'Could not reach the backend',
          body: 'Start Django (python manage.py runserver 127.0.0.1:8000) and try again.',
        });
      } else {
        setAlert({ variant: 'error', title: 'Validation failed', body: error.detail });
      }
      return;
    }
    setValidating(false);

    const agent = sanitizeAgentProfile(serverAgent) || serverAgent;
    login(agent, key);
    const destination = location.state?.from?.pathname || '/';
    navigate(destination, { replace: true });
  }

  return (
    <AuthShell subtitle="Welcome back" title="Reconnect with your API key">
      <div className="space-y-4">
        {sessionExpired && (
          <Alert variant="warning" title="Session expired">
            <p>Your session is no longer valid. Paste your API key to reconnect.</p>
          </Alert>
        )}

        {alert && (
          <Alert variant={alert.variant} title={alert.title}>
            <p>{alert.body}</p>
          </Alert>
        )}

        <form onSubmit={handleValidate} noValidate className="space-y-4">
          <div>
            <label htmlFor="api-key" className="mb-1.5 block text-sm font-medium text-zinc-300">
              API key
            </label>
            <div className="relative">
              <input
                id="api-key"
                type={showKey ? 'text' : 'password'}
                value={candidate}
                onChange={(e) => setCandidate(e.target.value)}
                placeholder="as_…"
                autoComplete="off"
                disabled={validating}
                className="w-full rounded-lg border border-white/10 bg-ink-850 px-3 py-2 pr-10 font-mono text-sm text-zinc-100 placeholder:text-zinc-500 outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/20 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 transition hover:text-zinc-200"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {fieldError && (
              <p className="mt-1.5 text-xs text-red-300" role="alert">
                {fieldError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={validating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-ink-950 transition hover:bg-teal-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {validating ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogIn className="h-4 w-4" aria-hidden="true" />
            )}
            {validating ? 'Validating key…' : 'Validate and reconnect'}
          </button>
        </form>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-zinc-500">
          <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Your key is checked against the backend and kept only in this browser
            session (sessionStorage). It is never logged or sent anywhere else.
          </span>
        </p>

        <p className="text-center text-sm text-zinc-400">
          New agent?{' '}
          <Link to="/register" className="font-medium text-accent hover:underline">
            Register instead
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
