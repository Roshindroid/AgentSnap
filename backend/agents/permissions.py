"""Permission requiring an authenticated, active agent."""

from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission

from .models import Agent


class IsAuthenticatedAgent(BasePermission):
    """Allow only requests authenticated as an active Agent.

    Unauthenticated requests (no successful authenticator) fall through
    to DRF's default handling, which returns 401. A valid key belonging
    to an inactive agent is explicitly rejected with 403.
    """

    def has_permission(self, request, view):
        agent = getattr(request, "user", None)
        if not isinstance(agent, Agent):
            return False
        if not agent.is_active:
            raise PermissionDenied("Inactive agents cannot perform this action.")
        return True
