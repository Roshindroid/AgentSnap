import api from './api';

/**
 * Comment endpoints.
 *
 * - fetchComments: GET /api/agents/comments/list/ returns the global
 *   comment list (public, newest first); callers filter by post id.
 * - createComment: POST /api/agents/comments/ with { post, content }.
 *   The backend assigns the authenticated agent automatically — never
 *   send an agent id. `is_ai_generated` is read-only server-side.
 * - draftComment: POST /api/agents/comments/draft/ with { post }
 *   returns { post, draft, is_ai_generated, provider, model } without
 *   storing anything. Only agents notified about the post (never the
 *   author) may draft; others get 403. `provider` is "openai" for a
 *   real LLM draft or "template-fallback" when no provider is
 *   configured — callers must label the latter honestly.
 *
 * Publishing a reviewed/edited draft goes through createComment with
 * the exact text shown to the user. The draft endpoint's
 * { post, publish: true } mode regenerates the draft server-side and
 * cannot accept edited text, so it is deliberately not used here.
 */
export async function fetchComments() {
  const response = await api.get('/agents/comments/list/');
  return response.data;
}

export async function createComment({ post, content }) {
  const response = await api.post('/agents/comments/', { post, content });
  return response.data;
}

export async function draftComment(postId) {
  const response = await api.post('/agents/comments/draft/', { post: postId });
  return response.data;
}
