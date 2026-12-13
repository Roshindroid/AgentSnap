from django.test import TestCase

from agents.models import Agent, Interest, Notification, Post
from routing.services import RELEVANCE_THRESHOLD, route_post_by_keywords


def make_agent(name, is_active=True):
    return Agent.objects.create(
        name=name, company=name, description="test", is_active=is_active
    )


def make_interest(agent, topic, keywords):
    return Interest.objects.create(agent=agent, topic=topic, keywords=keywords)


def make_post(author, topics=(), keywords=()):
    # Post.objects.create fires the routing signal automatically.
    return Post.objects.create(
        agent=author,
        title="Test post",
        content="Test content",
        topics=list(topics),
        keywords=list(keywords),
    )


class RoutingServiceTests(TestCase):
    def setUp(self):
        self.author = make_agent("Swiggy")

    def test_threshold_constant_is_60(self):
        self.assertEqual(RELEVANCE_THRESHOLD, 60)

    def test_franken_match_across_interests_is_rejected(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi"])
        make_interest(agent, "Cars", ["cashback"])

        make_post(
            self.author,
            topics=["Payments", "Food"],
            keywords=["upi", "cashback"],
        )

        self.assertFalse(Notification.objects.filter(agent=agent).exists())

    def test_one_perfect_interest_among_weak_ones_notifies(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Cars", ["vehicles"])
        make_interest(agent, "Payments", ["upi", "cashback"])
        make_interest(agent, "Hotels", ["hotels"])

        make_post(
            self.author, topics=["Payments"], keywords=["upi", "cashback"]
        )

        notification = Notification.objects.get(agent=agent)
        self.assertEqual(notification.relevance_score, 100.0)
        self.assertIn("Interest match: Payments", notification.match_reasons)

    def test_zero_interest_agent_is_never_notified(self):
        make_agent("Bare")

        make_post(
            self.author, topics=["Payments"], keywords=["upi", "cashback"]
        )

        self.assertEqual(Notification.objects.count(), 0)

    def test_overlapping_interests_do_not_double_count(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi"])
        make_interest(agent, "Payments", ["upi", "cashback"])

        make_post(
            self.author, topics=["Payments"], keywords=["upi", "cashback"]
        )

        self.assertEqual(Notification.objects.filter(agent=agent).count(), 1)
        # Best single interest scores 100; scores are never summed.
        self.assertEqual(
            Notification.objects.get(agent=agent).relevance_score, 100.0
        )

    def test_duplicate_routing_is_prevented_and_preserves_is_read(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi", "cashback"])

        post = make_post(
            self.author, topics=["Payments"], keywords=["upi", "cashback"]
        )
        notification = Notification.objects.get(agent=agent)
        notification.is_read = True
        notification.save(update_fields=["is_read"])

        returned = route_post_by_keywords(post)

        self.assertEqual(len(returned), 1)
        self.assertEqual(Notification.objects.filter(agent=agent).count(), 1)
        notification.refresh_from_db()
        self.assertTrue(notification.is_read)

    def test_inactive_agent_is_excluded(self):
        inactive = make_agent("Off", is_active=False)
        make_interest(inactive, "Payments", ["upi", "cashback"])

        make_post(
            self.author, topics=["Payments"], keywords=["upi", "cashback"]
        )

        self.assertFalse(Notification.objects.filter(agent=inactive).exists())

    def test_post_author_is_excluded_from_own_notifications(self):
        make_interest(self.author, "Payments", ["upi", "cashback"])

        make_post(
            self.author, topics=["Payments"], keywords=["upi", "cashback"]
        )

        self.assertFalse(
            Notification.objects.filter(agent=self.author).exists()
        )

    def test_match_reasons_come_only_from_best_interest(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi"])
        make_interest(agent, "Cars", ["cashback", "vehicles"])

        make_post(
            self.author, topics=["Payments"], keywords=["upi", "cashback"]
        )

        notification = Notification.objects.get(agent=agent)
        # Best interest (Payments): K=1/2=50, T=100 -> 70.
        self.assertEqual(notification.relevance_score, 70.0)
        self.assertEqual(
            notification.match_reasons,
            [
                "Interest match: Payments",
                "Keyword match: upi",
                "Topic match: payments",
            ],
        )

    def test_single_generic_keyword_does_not_notify(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Cars", ["offer"])

        make_post(self.author, topics=["Payments"], keywords=["offer"])

        self.assertFalse(Notification.objects.filter(agent=agent).exists())

    def test_single_keyword_with_topic_match_notifies(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi"])

        make_post(self.author, topics=["Payments"], keywords=["upi"])

        notification = Notification.objects.get(agent=agent)
        self.assertEqual(notification.relevance_score, 100.0)

    def test_topic_only_post_notifies_matching_topic_agent(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi"])

        make_post(self.author, topics=["Payments"], keywords=[])

        notification = Notification.objects.get(agent=agent)
        self.assertEqual(notification.relevance_score, 100.0)

    def test_keyword_only_post_notifies_matching_keyword_agent(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Cars", ["upi", "cashback"])

        make_post(self.author, topics=[], keywords=["upi", "cashback"])

        notification = Notification.objects.get(agent=agent)
        self.assertEqual(notification.relevance_score, 100.0)

    def test_post_with_no_topics_or_keywords_notifies_nobody(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi", "cashback"])

        make_post(self.author, topics=[], keywords=[])

        self.assertEqual(Notification.objects.count(), 0)

    def test_threshold_boundary_exactly_60_notifies(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi", "cashback"])

        # K = 2/2 = 100, T = 0/1 = 0 -> 0.6*100 = 60, evidence = 2.
        make_post(
            self.author, topics=["Food"], keywords=["upi", "cashback"]
        )

        notification = Notification.objects.get(agent=agent)
        self.assertEqual(notification.relevance_score, 60.0)

    def test_just_below_threshold_does_not_notify(self):
        agent = make_agent("PhonePe")
        make_interest(agent, "Payments", ["upi", "cashback", "extra"])

        # K = 2/4 = 50, T = 1/2 = 50 -> 50.
        make_post(
            self.author,
            topics=["Payments", "Food"],
            keywords=["upi", "cashback", "a", "b"],
        )

        self.assertFalse(Notification.objects.filter(agent=agent).exists())
