import api from './api';

/**
 * Interest creation (Phase 7).
 *
 * POST /api/agents/interests/ with { topic, keywords, description }.
 * The backend assigns the authenticated agent automatically — never
 * send an agent id. `keywords` must already be a clean string array
 * (see utils/terms); the backend re-validates it.
 *
 * There is intentionally no list/get function here: the backend has
 * no GET interests endpoint, so the page keeps a clearly-labelled
 * session-only record of what was created through the form instead
 * of pretending to read history back from the server.
 */
export async function createInterest({ topic, keywords, description }) {
  const response = await api.post('/agents/interests/', {
    topic,
    keywords,
    description,
  });
  return response.data;
}
