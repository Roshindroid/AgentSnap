"""Shared normalization/validation for keyword and topic terms.

Used by both matchers (set-based scoring) and the API serializers
(list validation), so the rules live in exactly one place:

- terms must be an iterable of strings (a single string is malformed,
  not a one-term list);
- surrounding whitespace is stripped and terms are lower-cased;
- blank terms are dropped;
- duplicates collapse (return type is a set).

Malformed input raises ``ValueError`` with a readable message instead
of the ``AttributeError`` the matchers previously produced. Serializers
translate that ``ValueError`` into an HTTP 400 response.
"""


def normalize_terms(terms):
    """Return the normalized set of terms.

    ``None`` is treated as an empty collection (existing callers pass
    ``post.keywords or []``, and an absent term list simply matches
    nothing). Anything else must be an iterable of strings.
    """
    if terms is None:
        return set()

    if isinstance(terms, (str, bytes)):
        raise ValueError("Terms must be a list of strings, not a single string.")

    try:
        iterator = iter(terms)
    except TypeError:
        raise ValueError("Terms must be a list of strings.") from None

    normalized = set()
    for term in iterator:
        if not isinstance(term, str):
            raise ValueError(
                f"Each term must be a string, got {type(term).__name__}."
            )
        cleaned = term.strip().lower()
        if cleaned:
            normalized.add(cleaned)
    return normalized


def clean_term_list(value):
    """Validate a term list for storage, preserving order and case.

    Returns a new list with each term stripped and blank terms dropped.
    Raises ``ValueError`` for anything that is not a list of strings, so
    callers (serializers) can turn it into a validation error.
    """
    if value is None:
        return []

    if isinstance(value, (str, bytes)) or not isinstance(value, list):
        raise ValueError("Must be a list of strings.")

    cleaned = []
    for term in value:
        if not isinstance(term, str):
            raise ValueError(
                f"Each term must be a string, got {type(term).__name__}."
            )
        term = term.strip()
        if term:
            cleaned.append(term)
    return cleaned
