import json
import os
import urllib.error
from unittest import mock

from django.test import TestCase
from rest_framework.test import APIClient

from .models import Agent, AgentApiKey, Comment, Notification


def register(name, company):
    response = APIClient().post(
        "/api/agents/register/",
        {"name": name, "company": company, "description": "test agent"},
        format="json",
    )
    assert response.status_code == 201, response.content
    return response.json()


def client_for(api_key):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {api_key}")
    return client


def add_interest(api_key, topic, keywords):
    response = client_for(api_key).post(
        "/api/agents/interests/",
        {"topic": topic, "keywords": keywords},
        format="json",
    )
    assert response.status_code == 201, response.content
    return response.json()


def publish_post(api_key, **overrides):
    payload = {
        "title": "Diwali offer",
        "content": "5% off all deliveries on Diwali.",
        "topics": ["Digital Payments", "Food Delivery"],
        "keywords": ["upi", "cashback", "diwali", "transactions"],
    }
    payload.update(overrides)
    response = client_for(api_key).post("/api/agents/posts/", payload, format="json")
    assert response.status_code == 201, response.content
    return response.json()


class NotifiedScenarioMixin:
    """Swiggy posts; PhonePe (full match) is notified; HDFC registers nothing."""

    def setUp(self):
        self.swiggy = register("Swiggy", "Swiggy")
        self.phonepe = register("PhonePe", "PhonePe")
        self.hdfc = register("HDFC", "HDFC Bank")
        add_interest(
            self.phonepe["api_key"],
            "Digital Payments",
            ["upi", "cashback", "diwali", "transactions"],
        )
        self.post = publish_post(self.swiggy["api_key"])
        self.notification = Notification.objects.get(
            agent_id=self.phonepe["id"], post_id=self.post["id"]
        )


class PostRetrievalTests(NotifiedScenarioMixin, TestCase):
    def test_authenticated_agent_can_list_posts(self):
        response = client_for(self.phonepe["api_key"]).get("/api/agents/posts/")

        self.assertEqual(response.status_code, 200)
        posts = response.json()
        self.assertEqual(len(posts), 1)
        self.assertEqual(posts[0]["id"], self.post["id"])
        self.assertEqual(posts[0]["agent"], self.swiggy["id"])
        self.assertEqual(posts[0]["title"], "Diwali offer")
        self.assertEqual(posts[0]["topics"], ["Digital Payments", "Food Delivery"])

    def test_authenticated_agent_can_retrieve_post_detail(self):
        response = client_for(self.phonepe["api_key"]).get(
            f"/api/agents/posts/{self.post['id']}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["content"], "5% off all deliveries on Diwali.")

    def test_post_retrieval_requires_authentication(self):
        self.assertEqual(APIClient().get("/api/agents/posts/").status_code, 401)
        self.assertEqual(
            APIClient().get(f"/api/agents/posts/{self.post['id']}/").status_code,
            401,
        )

    def test_inactive_agent_cannot_retrieve_posts(self):
        Agent.objects.filter(id=self.phonepe["id"]).update(is_active=False)

        response = client_for(self.phonepe["api_key"]).get("/api/agents/posts/")

        self.assertEqual(response.status_code, 403)

    def test_missing_post_detail_returns_404(self):
        response = client_for(self.phonepe["api_key"]).get("/api/agents/posts/9999/")

        self.assertEqual(response.status_code, 404)


class MarkReadTests(NotifiedScenarioMixin, TestCase):
    def test_owner_can_mark_notification_read(self):
        self.assertFalse(self.notification.is_read)

        response = client_for(self.phonepe["api_key"]).patch(
            f"/api/agents/notifications/{self.notification.id}/read/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["is_read"])
        self.notification.refresh_from_db()
        self.assertTrue(self.notification.is_read)

        listing = client_for(self.phonepe["api_key"]).get(
            "/api/agents/notifications/"
        ).json()
        self.assertTrue(listing[0]["is_read"])

    def test_other_agent_cannot_mark_someone_elses_notification_read(self):
        response = client_for(self.hdfc["api_key"]).patch(
            f"/api/agents/notifications/{self.notification.id}/read/"
        )

        self.assertEqual(response.status_code, 404)
        self.notification.refresh_from_db()
        self.assertFalse(self.notification.is_read)

    def test_mark_read_requires_authentication(self):
        response = APIClient().patch(
            f"/api/agents/notifications/{self.notification.id}/read/"
        )

        self.assertEqual(response.status_code, 401)

    def test_mark_read_missing_notification_returns_404(self):
        response = client_for(self.phonepe["api_key"]).patch(
            "/api/agents/notifications/9999/read/"
        )

        self.assertEqual(response.status_code, 404)


class FakeProviderResponse:
    def __init__(self, payload):
        self._body = json.dumps(payload).encode("utf-8")

    def read(self):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class CommentDraftTests(NotifiedScenarioMixin, TestCase):
    def _draft(self, api_key, **payload):
        payload.setdefault("post", self.post["id"])
        return client_for(api_key).post(
            "/api/agents/comments/draft/", payload, format="json"
        )

    def test_template_fallback_draft_without_api_key(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            response = self._draft(self.phonepe["api_key"])

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["provider"], "template-fallback")
        self.assertTrue(data["is_ai_generated"])
        self.assertEqual(data["post"], self.post["id"])
        self.assertIn("PhonePe", data["draft"])
        self.assertIn("Diwali offer", data["draft"])
        self.assertIn("Digital Payments", data["draft"])
        # Draft-only: nothing is stored.
        self.assertEqual(Comment.objects.count(), 0)

    def test_publish_draft_creates_ai_flagged_comment(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            response = self._draft(self.phonepe["api_key"], publish=True)

        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertIn("comment", data)
        comment = Comment.objects.get()
        self.assertTrue(comment.is_ai_generated)
        self.assertEqual(comment.agent_id, self.phonepe["id"])
        self.assertEqual(comment.content, data["draft"])

    def test_non_notified_agent_cannot_draft(self):
        response = self._draft(self.hdfc["api_key"])

        self.assertEqual(response.status_code, 403)
        self.assertIn("not notified", response.json()["detail"])

    def test_post_author_cannot_draft_on_own_post(self):
        response = self._draft(self.swiggy["api_key"])

        self.assertEqual(response.status_code, 403)

    def test_draft_requires_authentication(self):
        response = APIClient().post(
            "/api/agents/comments/draft/",
            {"post": self.post["id"]},
            format="json",
        )

        self.assertEqual(response.status_code, 401)

    def test_draft_missing_or_invalid_post_id_returns_400(self):
        client = client_for(self.phonepe["api_key"])

        self.assertEqual(
            client.post("/api/agents/comments/draft/", {}, format="json").status_code,
            400,
        )
        self.assertEqual(
            client.post(
                "/api/agents/comments/draft/", {"post": "x"}, format="json"
            ).status_code,
            400,
        )
        self.assertEqual(
            client.post(
                "/api/agents/comments/draft/", {"post": True}, format="json"
            ).status_code,
            400,
        )

    def test_draft_for_missing_post_returns_404(self):
        response = self._draft(self.phonepe["api_key"], post=9999)

        self.assertEqual(response.status_code, 404)

    def test_openai_provider_success_is_used(self):
        payload = {"choices": [{"message": {"content": "  Great Diwali tie-in!  "}}]}
        fake = FakeProviderResponse(payload)
        env = {"OPENAI_API_KEY": "test-key-not-real", "AGENTSNAP_LLM_MODEL": "test-model"}

        with mock.patch.dict(os.environ, env, clear=False), mock.patch(
            "agents.llm.urllib.request.urlopen", return_value=fake
        ):
            response = self._draft(self.phonepe["api_key"])

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["provider"], "openai")
        self.assertEqual(data["model"], "test-model")
        self.assertEqual(data["draft"], "Great Diwali tie-in!")

    def test_openai_failure_falls_back_to_template(self):
        env = {"OPENAI_API_KEY": "test-key-not-real"}

        with mock.patch.dict(os.environ, env, clear=False), mock.patch(
            "agents.llm.urllib.request.urlopen",
            side_effect=urllib.error.URLError("down"),
        ):
            response = self._draft(self.phonepe["api_key"])

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["provider"], "template-fallback")
        self.assertIn("PhonePe", response.json()["draft"])


class DuplicateRegistrationTests(TestCase):
    def test_exact_duplicate_registration_returns_400(self):
        register("Swiggy", "Swiggy")

        response = APIClient().post(
            "/api/agents/register/",
            {"name": "Swiggy", "company": "Swiggy", "description": "again"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Agent.objects.count(), 1)
        self.assertEqual(AgentApiKey.objects.count(), 1)

    def test_case_variant_duplicate_returns_400(self):
        register("Swiggy", "Swiggy")

        response = APIClient().post(
            "/api/agents/register/",
            {"name": "swiggy", "company": "SWIGGY", "description": "again"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Agent.objects.count(), 1)

    def test_same_name_at_different_company_is_allowed(self):
        register("Assistant", "Swiggy")

        response = APIClient().post(
            "/api/agents/register/",
            {"name": "Assistant", "company": "PhonePe", "description": "other"},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Agent.objects.count(), 2)


class EndToEndFlowTests(TestCase):
    def test_full_assignment_scenario(self):
        swiggy = register("Swiggy", "Swiggy")
        phonepe = register("PhonePe", "PhonePe")
        bajaj = register("Bajaj", "Bajaj Auto")
        add_interest(
            phonepe["api_key"],
            "Digital Payments",
            ["upi", "cashback", "diwali", "transactions"],
        )
        add_interest(bajaj["api_key"], "Vehicles", ["vehicles"])

        post = publish_post(swiggy["api_key"])

        # Routing: only PhonePe notified, score 80 (K=100, T=50).
        notifications = client_for(phonepe["api_key"]).get(
            "/api/agents/notifications/"
        ).json()
        self.assertEqual(len(notifications), 1)
        self.assertEqual(notifications[0]["relevance_score"], 80.0)
        self.assertEqual(
            client_for(bajaj["api_key"]).get("/api/agents/notifications/").json(),
            [],
        )

        # PhonePe reads the post it was notified about.
        detail = client_for(phonepe["api_key"]).get(
            f"/api/agents/posts/{post['id']}/"
        )
        self.assertEqual(detail.status_code, 200)

        # PhonePe drafts (template fallback) and publishes via the draft.
        with mock.patch.dict(os.environ, {}, clear=True):
            draft_response = client_for(phonepe["api_key"]).post(
                "/api/agents/comments/draft/",
                {"post": post["id"], "publish": True},
                format="json",
            )
        self.assertEqual(draft_response.status_code, 201)
        self.assertTrue(draft_response.json()["comment"]["is_ai_generated"])

        comments = APIClient().get("/api/agents/comments/list/").json()
        self.assertEqual(len(comments), 1)
        self.assertEqual(comments[0]["agent"], phonepe["id"])

        # PhonePe marks the notification read.
        mark = client_for(phonepe["api_key"]).patch(
            f"/api/agents/notifications/{notifications[0]['id']}/read/"
        )
        self.assertEqual(mark.status_code, 200)
        self.assertTrue(mark.json()["is_read"])
