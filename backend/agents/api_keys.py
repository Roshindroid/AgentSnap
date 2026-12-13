"""API key issuance and verification for agents.

Key format presented to clients::

    as_<key_id>.<secret>

``key_id`` is a public identifier used to locate the stored hash row;
``secret`` is a 256-bit random value. Because the secret is
high-entropy (unlike a human password), a fast SHA-256 digest compared
in constant time is appropriate and avoids per-request PBKDF2 cost.
Only the digest is persisted. The raw key is returned exactly once
from :func:`issue_api_key` and is never logged or stored.
"""

import hashlib
import hmac
import secrets

from django.utils import timezone

from .models import AgentApiKey

KEY_PREFIX = "as_"
_KEY_ID_BYTES = 8  # token_hex(8) -> 16 hex chars
_SECRET_BYTES = 32  # token_urlsafe(32) -> 43 chars


def _hash_secret(secret):
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def issue_api_key(agent):
    """Create a new active API key for ``agent``; return the raw key once."""
    key_id = secrets.token_hex(_KEY_ID_BYTES)
    secret = secrets.token_urlsafe(_SECRET_BYTES)
    AgentApiKey.objects.create(
        agent=agent,
        key_id=key_id,
        key_hash=_hash_secret(secret),
        is_active=True,
    )
    return f"{KEY_PREFIX}{key_id}.{secret}"


def parse_api_key(raw_key):
    """Split a presented key into ``(key_id, secret)`` or return ``None``."""
    if not raw_key or not isinstance(raw_key, str):
        return None
    if not raw_key.startswith(KEY_PREFIX):
        return None
    key_id, separator, secret = raw_key[len(KEY_PREFIX):].partition(".")
    if not separator or not key_id or not secret:
        return None
    return key_id, secret


def verify_api_key(raw_key):
    """Return the active ``AgentApiKey`` for a valid raw key, else ``None``.

    Constant-shape failures: malformed format, unknown ``key_id``,
    revoked key, and wrong secret all return ``None`` so callers cannot
    (and must not) distinguish them. On success ``last_used_at`` is
    updated.
    """
    parsed = parse_api_key(raw_key)
    if parsed is None:
        return None
    key_id, secret = parsed

    try:
        api_key = AgentApiKey.objects.select_related("agent").get(key_id=key_id)
    except AgentApiKey.DoesNotExist:
        return None

    if not api_key.is_active:
        return None
    if not hmac.compare_digest(_hash_secret(secret), api_key.key_hash):
        return None

    api_key.last_used_at = timezone.now()
    api_key.save(update_fields=["last_used_at"])
    return api_key
