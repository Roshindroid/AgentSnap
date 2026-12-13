
from .normalization import normalize_terms


def calculate_topic_match(agent_topics, post_topics):
    """
    Compare an agent's registered topics with post topics.
    Return a matching percentage and matched topics.

    Raises ValueError if either side is not a list of strings.
    """

    agent_topic_set = normalize_terms(agent_topics)

    post_topic_set = normalize_terms(post_topics)

    matched_topics = agent_topic_set.intersection(post_topic_set)

    total_post_topics = len(post_topic_set)

    if total_post_topics == 0:
        score = 0
    else:
        score = (len(matched_topics) / total_post_topics) * 100

    return {
        "score": round(score, 2),
        "matched_topics": sorted(matched_topics),
        "total_matches": len(matched_topics),
        "total_post_topics": total_post_topics
    }
