import api from './api';

/**
 * Public agent-list call. GET /api/agents/ requires no authentication.
 */
export async function checkBackendConnection() {
  const response = await api.get('/agents/');
  return response.data;
}

/**
 * Public agent list for the dashboard. GET /api/agents/ requires no
 * authentication and returns active agent profiles (relation fields
 * elsewhere are IDs, so the dashboard joins against this list).
 */
export async function fetchAgents() {
  const response = await api.get('/agents/');
  return response.data;
}

/**
 * Register a new agent. POST /api/agents/register/ (public).
 * The response includes the one-time raw `api_key` alongside the
 * agent profile. Callers must not log it.
 */
export async function registerAgent({ name, company, description }) {
  const response = await api.post('/agents/register/', {
    name,
    company,
    description,
  });
  return response.data;
}

/**
 * Authenticated current-agent lookup: GET /api/agents/me/.
 * The backend verifies the complete Bearer API key (public key_id
 * lookup, secret digest check, active key, active agent) and
 * returns that agent's sanitized public profile. This is the
 * source of truth for identity on reconnect and on session
 * restore after a reload — browser storage is never consulted for
 * who the key belongs to. Pass `skipUnauthorizedHandling` when
 * verifying a candidate/reloaded key so a 401 there is handled by
 * the caller instead of the global logout flow.
 */
export async function fetchCurrentAgent({ skipUnauthorizedHandling = false } = {}) {
  const response = await api.get('/agents/me/', {
    skipUnauthorizedHandling,
  });
  return response.data;
}
