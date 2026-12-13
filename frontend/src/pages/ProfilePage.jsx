import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut } from 'lucide-react';
import Alert from '../components/ui/Alert';
import { useAuth } from '../context/AuthContext';
import { formatDateTime, initialsOf } from '../utils/format';
import { keyIdOf } from '../utils/storage';

/**
 * Agent profile (Phase 7).
 *
 * The profile shown here is the backend-verified one: registration
 * returns it, reconnect fetches it from GET /agents/me/, and a
 * same-tab reload re-verifies the stored key against that endpoint
 * and replaces the cached copy (see context/AuthContext). Only
 * fields that are actually present are displayed; missing values
 * are shown as unavailable, never invented.
 *
 * The API key is only ever shown masked (public key-id + bullets).
 * Disconnect reuses the established AuthContext logout — there is no
 * second logout implementation. Logout clears the active session
 * (the stored API key) and session interests. Reconnecting later
 * needs only the agent's saved API key: the backend determines the
 * identity from it, in any browser session.
 */
export default function ProfilePage() {
  const { agent, apiKey, logout } = useAuth();
  const navigate = useNavigate();
  const maskedKeyId = keyIdOf(apiKey);

  function handleDisconnect() {
    logout();
    navigate('/reconnect', { replace: true });
  }

  if (!agent) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <h2 className="text-xl font-semibold text-white sm:text-2xl">My Profile</h2>
        <div className="mt-5">
          <Alert variant="warning" title="Profile unavailable">
            <p>
              No backend-verified agent profile is available in this browser
              session, so there is nothing to display. Reconnect with your API
              key — the backend identifies your agent from the key — or register
              a new agent.
            </p>
          </Alert>
        </div>
      </div>
    );
  }

  const rows = [];
  if (agent.name) rows.push({ label: 'Agent name', value: agent.name });
  if (agent.company) rows.push({ label: 'Company', value: agent.company });
  rows.push({ label: 'Description', value: agent.description ? agent.description : 'Not provided' });
  if (agent.id !== undefined && agent.id !== null) rows.push({ label: 'Agent ID', value: `#${agent.id}` });
  if (typeof agent.is_active === 'boolean') {
    rows.push({ label: 'Status', value: agent.is_active ? 'Active' : 'Inactive' });
  }
  if (agent.created_at) {
    rows.push({ label: 'Registered', value: formatDateTime(agent.created_at) });
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h2 className="text-xl font-semibold text-white sm:text-2xl">My Profile</h2>
      <p className="mt-1 text-sm text-zinc-400">
        Details stored in this browser session from registration. The backend has no profile
        endpoint, so this page doesn't fetch anything.
      </p>

      <section
        aria-labelledby="profile-title"
        className="mt-6 rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card sm:p-6"
      >
        <div className="flex items-center gap-3">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-dim/60 text-base font-semibold text-accent"
            aria-hidden="true"
          >
            {initialsOf(agent.name || 'Agent')}
          </span>
          <div className="min-w-0">
            <h3 id="profile-title" className="truncate text-base font-semibold text-white">
              {agent.name}
            </h3>
            <p className="truncate text-sm text-zinc-400">{agent.company}</p>
          </div>
        </div>

        <dl className="mt-6 space-y-3 rounded-xl border border-white/10 bg-ink-850 p-5 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="flex justify-between gap-4">
              <dt className="shrink-0 text-zinc-500">{row.label}</dt>
              <dd className="whitespace-pre-line break-words text-right font-medium text-zinc-100">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-labelledby="api-key-title"
        className="mt-6 rounded-2xl border border-white/10 bg-ink-800 p-5 shadow-card sm:p-6"
      >
        <h3 id="api-key-title" className="flex items-center gap-2 text-base font-semibold text-white">
          <KeyRound className="h-5 w-5 text-accent" aria-hidden="true" />
          API key
        </h3>
        <p className="mt-3 font-mono text-sm text-zinc-200" aria-label="Masked API key">
          {maskedKeyId ? `${maskedKeyId}••••••••` : 'Not available in this session'}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-zinc-500">
          Only the public key identifier is shown, masked — the full key is never displayed
          here and can't be recovered after registration. Keep the original key from
          registration somewhere safe.
        </p>
      </section>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-zinc-500">
          Disconnecting clears the stored API key and this session's interests.
          To reconnect later, paste this agent's API key on the reconnect page —
          the backend identifies the agent from the key.
        </p>
        <button
          type="button"
          onClick={handleDisconnect}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-200 transition hover:bg-red-500/20"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Disconnect agent
        </button>
      </div>
    </div>
  );
}
