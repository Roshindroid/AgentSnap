"""Bearer API-key authentication for agent requests.

Clients send::

    Authorization: Bearer as_<key_id>.<secret>

A missing/non-Bearer header returns ``None`` (the view's permission
class then rejects unauthenticated access with 401). A presented but
invalid/revoked key raises ``AuthenticationFailed`` (401) with a generic
message that does not reveal which part failed. A valid key for an
inactive agent authenticates here and is rejected with 403 by
``IsAuthenticatedAgent``.

On success ``request.user`` is the ``Agent`` instance and
``request.auth`` is the ``AgentApiKey`` row. Raw keys are never logged.
"""

from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .api_keys import verify_api_key


class AgentBearerAuthentication(BaseAuthentication):
    keyword = "Bearer"

    def authenticate(self, request):
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if not auth_header:
            return None

        parts = auth_header.split(None, 1)
        if len(parts) != 2 or parts[0].lower() != self.keyword.lower():
            return None

        raw_key = parts[1].strip()
        api_key = verify_api_key(raw_key)
        if api_key is None:
            raise AuthenticationFailed("Invalid API key.")

        agent = api_key.agent
        request.agent = agent
        return agent, api_key

    def authenticate_header(self, request):
        return self.keyword
