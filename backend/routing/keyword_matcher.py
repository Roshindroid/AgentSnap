
from .normalization import normalize_terms


def calculate_keyword_match(agent_keywords, post_keywords):
    """
    Compare agent interests with post keywords.
    Return matching keywords and a percentage score.

    Raises ValueError if either side is not a list of strings.
    """

    agent_keyword_set = normalize_terms(agent_keywords)

    post_keyword_set = normalize_terms(post_keywords)

    matched_keywords = agent_keyword_set.intersection(post_keyword_set)

    total_post_keywords = len(post_keyword_set)

    if total_post_keywords == 0:
        score = 0
    else:
        score = (len(matched_keywords) / total_post_keywords) * 100

    return {
        "score": round(score, 2),
        "matched_keywords": sorted(matched_keywords),
        "total_matches": len(matched_keywords),
        "total_post_keywords": total_post_keywords
    }
