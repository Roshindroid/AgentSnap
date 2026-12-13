import api from './api';

/**
 * Authenticated notifications for the signed-in agent.
 * GET /api/agents/notifications/ is scoped server-side to the caller,
 * so this only ever returns the current agent's notifications.
 * A 401 here is handled globally by AuthContext (logout + reconnect);
 * a 403 (inactive agent) rejects normally and is shown in-page.
 */
export async function fetchNotifications() {
  const response = await api.get('/agents/notifications/');
  return response.data;
}

/**
 * Mark one of the caller's own notifications as read.
 * PATCH /api/agents/notifications/<id>/read/ (POST is also accepted
 * by the backend, but PATCH is preferred). Ownership is checked
 * server-side: another agent's notification returns 404. No agent id
 * is sent. Returns the updated serialized notification; marking an
 * already-read notification is idempotent (200, still read).
 * There is no mark-as-unread endpoint.
 */
export async function markNotificationRead(notificationId) {
  const response = await api.patch(`/agents/notifications/${notificationId}/read/`);
  return response.data;
}
