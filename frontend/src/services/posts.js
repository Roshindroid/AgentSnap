import api from './api';

/**
 * Authenticated posts probe: GET /api/agents/posts/.
 * Used to validate a candidate API key during reconnect and to verify
 * an existing session. Pass `skipUnauthorizedHandling` when validating
 * a pasted key so a 401 there doesn't trigger the global logout flow.
 */
export async function fetchPosts({ skipUnauthorizedHandling = false } = {}) {
  const response = await api.get('/agents/posts/', {
    skipUnauthorizedHandling,
  });
  return response.data;
}

/**
 * Fetch one post by id: GET /api/agents/posts/<id>/ (authenticated).
 * Rejects with the normalized error shape — 404 when the post does
 * not exist, 403 for an inactive agent, 401 handled globally.
 */
export async function fetchPost(postId) {
  const response = await api.get(`/agents/posts/${postId}/`);
  return response.data;
}

/**
 * Publish a post for the authenticated agent.
 * POST /api/agents/posts/ with { title, content, topics, keywords }.
 * The backend assigns the author from the API key — never send an
 * `agent` id. Topics/keywords must already be clean string arrays
 * (see utils/terms). Returns the serialized created post.
 * Errors reject with the normalized shape from services/api.
 */
export async function createPost({ title, content, topics, keywords }) {
  const response = await api.post('/agents/posts/', {
    title,
    content,
    topics,
    keywords,
  });
  return response.data;
}
