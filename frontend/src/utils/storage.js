/**
 * Browser-session storage for the active agent session.
 *
 * Uses sessionStorage (never localStorage): the API key and profile are
 * forgotten when the browser tab/session ends. Nothing here is ever
 * logged or placed in a URL.
 *
 * Agent identity is owned by the backend database, not by browser
 * storage. `agentsnap.session` is only a same-tab reload cache: the
 * current agent's public profile (as returned by the backend at
 * registration/reconnect) plus the raw API key. On reload the app
 * re-verifies that key against `GET /agents/me/` and replaces the
 * cached profile with the server's, so editing sessionStorage can
 * never forge an identity. Disconnect removes this key, so no
 * API-key secret remains. There are deliberately no profile hints:
 * reconnect asks the backend who the key belongs to.
 */

const SESSION_KEY = 'agentsnap.session';
const SESSION_INTERESTS_KEY = 'agentsnap.sessionInterests';

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Public key identifier (`as_<key_id>`) embedded in a raw API key,
 * e.g. "as_0123456789abcdef.…" → "as_0123456789abcdef".
 * This is the non-secret part (shown masked on the profile page).
 */
function normalizeKeyId(value) {
  if (!value || typeof value !== 'string') return null;
  let candidate = value.trim();
  if (candidate.startsWith('as_')) candidate = candidate.slice(3);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(candidate)) return null;
  return `as_${candidate.toLowerCase()}`;
}

export function keyIdOf(apiKey) {
  if (!apiKey || typeof apiKey !== 'string') return null;
  const trimmed = apiKey.trim();
  const dot = trimmed.indexOf('.');
  if (dot <= 0 || !trimmed.slice(dot + 1)) return null;
  return normalizeKeyId(trimmed.slice(0, dot));
}

/**
 * Reduce any agent-shaped value to the public profile fields the
 * backend serializer exposes — and nothing else. Returns null when
 * the value cannot be a real agent profile (no positive integer id,
 * or no name/company). Secrets and unknown fields are dropped.
 * Callers pass backend-returned profiles here; the result is only a
 * display/session cache, never an identity source.
 */
export function sanitizeAgentProfile(agent) {
  if (!isPlainObject(agent)) return null;
  const id = Number(agent.id);
  const name = typeof agent.name === 'string' ? agent.name.trim() : '';
  const company = typeof agent.company === 'string' ? agent.company.trim() : '';
  if (!Number.isInteger(id) || id <= 0 || !name || !company) return null;
  const sanitized = {
    id,
    name,
    company,
    description: typeof agent.description === 'string' ? agent.description : '',
    is_active: typeof agent.is_active === 'boolean' ? agent.is_active : true,
  };
  if (typeof agent.created_at === 'string' && agent.created_at) {
    sanitized.created_at = agent.created_at;
  }
  return sanitized;
}

export function loadSession() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.agent || !parsed.apiKey) return null;
    return { agent: parsed.agent, apiKey: parsed.apiKey };
  } catch {
    return null;
  }
}

export function saveSession(agent, apiKey) {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ agent, apiKey }));
  } catch {
    // Storage unavailable (private mode etc.) — session stays in memory only.
  }
}

/**
 * Clear the active session (the only place the raw API key is
 * stored). Reconnecting afterwards needs only the agent's saved
 * API key: the backend determines the identity from it.
 */
export function clearSession() {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore: nothing to clear.
  }
}

/**
 * Session-only record of interests created through the My Interests
 * page during this browser session. The backend has no interests
 * list endpoint, so this is NOT account history fetched from the
 * server — it only remembers what this page successfully submitted.
 * Stored per agent id so a different agent signing in on the same
 * tab never sees the previous agent's entries. Lost when the browser
 * session ends (sessionStorage semantics).
 */
export function loadSessionInterests(agentId) {
  try {
    const raw = window.sessionStorage.getItem(SESSION_INTERESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.agentId !== agentId || !Array.isArray(parsed.items)) return [];
    return parsed.items;
  } catch {
    return [];
  }
}

export function saveSessionInterests(agentId, items) {
  try {
    window.sessionStorage.setItem(
      SESSION_INTERESTS_KEY,
      JSON.stringify({ agentId, items }),
    );
  } catch {
    // Storage unavailable — the list simply won't persist.
  }
}

export function clearSessionInterests() {
  try {
    window.sessionStorage.removeItem(SESSION_INTERESTS_KEY);
  } catch {
    // Ignore: nothing to clear.
  }
}
