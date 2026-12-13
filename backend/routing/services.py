
from agents.models import Agent, Notification
from .normalization import normalize_terms
from .relevance_engine import calculate_relevance

RELEVANCE_THRESHOLD = 60


def route_post_by_keywords(post, threshold=RELEVANCE_THRESHOLD):
    """
    Find relevant agents using keyword and topic matching.
    Create notifications for agents meeting the threshold.

    Each agent interest is scored independently against the post and
    the agent's score is its best single interest's score. Terms are
    never combined across interests, so a post cannot be notified on
    the strength of keywords from one interest plus the topic of
    another. Match reasons come only from the best-matching interest
    and name that interest's topic.
    """

    agents = Agent.objects.filter(
        is_active=True
    ).exclude(
        id=post.agent_id
    ).prefetch_related("interests")

    post_keywords = post.keywords or []
    post_topics = post.topics or []
    post_keyword_set = normalize_terms(post_keywords)
    post_topic_set = normalize_terms(post_topics)

    notifications = []

    for agent in agents:

        best_result = None
        best_interest = None

        for interest in agent.interests.all():  # type: ignore[attr-defined]

            # Prefilter: an interest sharing no keyword and no topic
            # with the post cannot score above zero, so skip scoring it.
            interest_keyword_set = normalize_terms(interest.keywords or [])
            interest_topic_set = normalize_terms([interest.topic])
            if interest_keyword_set.isdisjoint(post_keyword_set) and \
                    interest_topic_set.isdisjoint(post_topic_set):
                continue

            result = calculate_relevance(
                agent_keywords=interest.keywords or [],
                post_keywords=post_keywords,
                agent_topics=[interest.topic],
                post_topics=post_topics,
            )

            if best_result is None or \
                    result["relevance_score"] > best_result["relevance_score"]:
                best_result = result
                best_interest = interest

        if best_result is None or best_interest is None:
            continue

        score = best_result["relevance_score"]

        if score >= threshold:

            match_reasons = [f"Interest match: {best_interest.topic}"]

            match_reasons.extend([
                f"Keyword match: {keyword}"
                for keyword in best_result["matched_keywords"]
            ])

            match_reasons.extend([
                f"Topic match: {topic}"
                for topic in best_result["matched_topics"]
            ])

            notification, created = Notification.objects.update_or_create(
                agent=agent,
                post=post,
                defaults={
                    "relevance_score": score,
                    "match_reasons": match_reasons,
                }
            )

            notifications.append(notification)

    return notifications
