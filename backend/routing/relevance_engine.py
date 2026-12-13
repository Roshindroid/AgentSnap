
from .keyword_matcher import calculate_keyword_match
from .topic_matcher import calculate_topic_match

KEYWORD_WEIGHT = 0.6
TOPIC_WEIGHT = 0.4

# A single matched keyword is weak evidence on its own (one generic
# word should not notify an agent); a topic match counts double because
# a topic is the agent's declared primary interest area.
TOPIC_EVIDENCE_WEIGHT = 2


def calculate_relevance(
    agent_keywords,
    post_keywords,
    agent_topics,
    post_topics
):
    """Score one agent interest (or flat term lists) against a post.

    Weights renormalize over the dimensions the post actually has:
    a topic-only post is scored on topics alone instead of being
    capped at 40 by an absent keyword dimension (and vice versa).

    Evidence discount: ``evidence = matched_keywords + 2`` if any topic
    matched. A lone matched keyword (evidence 1) halves the score, so
    one generic keyword can never notify on its own.
    """
    keyword_result = calculate_keyword_match(
        agent_keywords,
        post_keywords
    )

    topic_result = calculate_topic_match(
        agent_topics,
        post_topics
    )

    keyword_score = keyword_result["score"]
    topic_score = topic_result["score"]

    has_keywords = keyword_result["total_post_keywords"] > 0
    has_topics = topic_result["total_post_topics"] > 0

    if has_keywords and has_topics:
        final_score = (
            keyword_score * KEYWORD_WEIGHT
            + topic_score * TOPIC_WEIGHT
        )
    elif has_keywords:
        final_score = keyword_score
    elif has_topics:
        final_score = topic_score
    else:
        final_score = 0

    evidence_count = keyword_result["total_matches"]
    if topic_result["total_matches"] > 0:
        evidence_count += TOPIC_EVIDENCE_WEIGHT

    single_clue_discount = evidence_count == 1
    if single_clue_discount:
        final_score *= 0.5

    return {
        "relevance_score": round(final_score, 2),
        "keyword_score": keyword_score,
        "topic_score": topic_score,
        "matched_keywords": keyword_result["matched_keywords"],
        "matched_topics": topic_result["matched_topics"],
        "total_keyword_matches": keyword_result["total_matches"],
        "total_topic_matches": topic_result["total_matches"],
        "evidence_count": evidence_count,
        "single_clue_discount": single_clue_discount,
    }
