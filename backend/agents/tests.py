from django.test import TestCase
from rest_framework.test import APIClient

from .models import Agent, Interest, Notification, Post


class TermValidationRegressionTests(TestCase):
    """Malformed keywords/topics must return HTTP 400, never HTTP 500."""

    def setUp(self):
        self.client = APIClient()
        self.agent_id, agent_key = self._register("Swiggy", "Swiggy")
        self.other_id, other_key = self._register("PhonePe", "PhonePe")
        self.agent_client = self._authenticated_client(agent_key)
        self.other_client = self._authenticated_client(other_key)

    def _register(self, name, company):
        response = APIClient().post(
            "/api/agents/register/",
            {"name": name, "company": company, "description": "test agent"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        data = response.json()
        return data["id"], data["api_key"]

    def _authenticated_client(self, api_key):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {api_key}")
        return client

    def _post_payload(self, **overrides):
        payload = {
            "agent": self.agent_id,
            "title": "Diwali offer",
            "content": "5% off all deliveries on Diwali.",
            "topics": ["Digital Payments"],
            "keywords": ["upi", "cashback"],
        }
        payload.update(overrides)
        return payload

    # --- malformed post input -> 400, nothing persisted ---

    def test_post_with_non_string_keyword_returns_400(self):
        response = self.agent_client.post(
            "/api/agents/posts/",
            self._post_payload(keywords=[123]),
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("keywords", response.json())
        self.assertEqual(Post.objects.count(), 0)

    def test_post_with_non_string_topic_returns_400(self):
        response = self.agent_client.post(
            "/api/agents/posts/",
            self._post_payload(topics=[123]),
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("topics", response.json())
        self.assertEqual(Post.objects.count(), 0)

    def test_post_with_string_keywords_returns_400(self):
        response = self.agent_client.post(
            "/api/agents/posts/",
            self._post_payload(keywords="upi"),
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("keywords", response.json())
        self.assertEqual(Post.objects.count(), 0)

    def test_post_with_string_topics_returns_400(self):
        response = self.agent_client.post(
            "/api/agents/posts/",
            self._post_payload(topics="Digital Payments"),
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("topics", response.json())
        self.assertEqual(Post.objects.count(), 0)

    def test_post_with_object_topics_returns_400(self):
        response = self.agent_client.post(
            "/api/agents/posts/",
            self._post_payload(topics={"name": "Payments"}),
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("topics", response.json())
        self.assertEqual(Post.objects.count(), 0)

    # --- malformed interest input -> 400, nothing persisted ---

    def test_interest_with_string_keywords_returns_400(self):
        response = self.other_client.post(
            "/api/agents/interests/",
            {
                "agent": self.other_id,
                "topic": "Digital Payments",
                "keywords": "upi",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("keywords", response.json())
        self.assertEqual(Interest.objects.count(), 0)

    def test_interest_with_non_string_keyword_returns_400(self):
        response = self.other_client.post(
            "/api/agents/interests/",
            {
                "agent": self.other_id,
                "topic": "Digital Payments",
                "keywords": ["upi", 42],
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("keywords", response.json())
        self.assertEqual(Interest.objects.count(), 0)

    # --- previously valid input still works unchanged ---

    def test_valid_post_still_creates_notification(self):
        interest_response = self.other_client.post(
            "/api/agents/interests/",
            {
                "agent": self.other_id,
                "topic": "Digital Payments",
                "keywords": ["upi", "cashback"],
            },
            format="json",
        )
        self.assertEqual(interest_response.status_code, 201)

        response = self.agent_client.post(
            "/api/agents/posts/", self._post_payload(), format="json"
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Post.objects.count(), 1)
        notification = Notification.objects.get()
        self.assertEqual(notification.agent_id, self.other_id)
        self.assertEqual(notification.relevance_score, 100.0)

    def test_terms_are_stripped_and_match_case_insensitively(self):
        self.other_client.post(
            "/api/agents/interests/",
            {
                "agent": self.other_id,
                "topic": " digital payments ",
                "keywords": [" UPI "],
            },
            format="json",
        )

        response = self.agent_client.post(
            "/api/agents/posts/",
            self._post_payload(keywords=["upi"]),
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["keywords"], ["upi"])
        self.assertTrue(
            Notification.objects.filter(agent_id=self.other_id).exists()
        )
        self.assertEqual(Agent.objects.count(), 2)
