import hashlib
import io
import secrets

from django.core.management import CommandError, call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .admin import AgentApiKeyAdmin
from .api_keys import issue_api_key, parse_api_key, verify_api_key
from .models import Agent, AgentApiKey, Comment, Interest, Notification, Post


def register_agent(name="Swiggy", company="Swiggy"):
    """Register via the public API; return the full response body."""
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


def raw_client_with_header(header_value):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=header_value)
    return client


def create_interest(api_key, agent_id=None, **overrides):
    payload = {
        "topic": "Digital Payments",
        "keywords": ["upi", "cashback", "diwali", "transactions"],
    }
    if agent_id is not None:
        payload["agent"] = agent_id
    payload.update(overrides)
    return client_for(api_key).post("/api/agents/interests/", payload, format="json")


def create_post(api_key, agent_id=None, **overrides):
    payload = {
        "title": "Diwali offer",
        "content": "5% off all deliveries on Diwali.",
        "topics": ["Digital Payments", "Food Delivery"],
        "keywords": ["upi", "cashback", "diwali", "transactions"],
    }
    if agent_id is not None:
        payload["agent"] = agent_id
    payload.update(overrides)
    return client_for(api_key).post("/api/agents/posts/", payload, format="json")


class RegistrationAndKeyStorageTests(TestCase):
    def test_register_returns_raw_key_once_with_public_id_and_secret(self):
        data = register_agent()

        self.assertIn("api_key", data)
        parsed = parse_api_key(data["api_key"])
        self.assertIsNotNone(parsed)
        key_id, secret = parsed
        self.assertTrue(key_id)
        self.assertTrue(secret)

        stored = AgentApiKey.objects.get(agent_id=data["id"])
        self.assertEqual(stored.key_id, key_id)
        self.assertTrue(stored.is_active)

    def test_only_a_hash_of_the_secret_is_stored(self):
        data = register_agent()
        _, secret = parse_api_key(data["api_key"])
        stored = AgentApiKey.objects.get(agent_id=data["id"])

        self.assertNotEqual(stored.key_hash, data["api_key"])
        self.assertNotIn(secret, stored.key_hash)
        expected_digest = hashlib.sha256(secret.encode("utf-8")).hexdigest()
        self.assertEqual(stored.key_hash, expected_digest)

    def test_hash_and_raw_key_not_exposed_in_agent_list(self):
        data = register_agent()
        _, secret = parse_api_key(data["api_key"])
        stored_hash = AgentApiKey.objects.get(agent_id=data["id"]).key_hash

        response = APIClient().get("/api/agents/")
        self.assertEqual(response.status_code, 200)
        body = response.content.decode()
        self.assertNotIn("api_key", response.json()[0])
        self.assertNotIn("key_hash", response.json()[0])
        self.assertNotIn(stored_hash, body)
        self.assertNotIn(secret, body)

    def test_two_registrations_get_unique_keys(self):
        first = register_agent("Swiggy", "Swiggy")
        second = register_agent("PhonePe", "PhonePe")

        self.assertNotEqual(first["api_key"], second["api_key"])
        self.assertNotEqual(
            parse_api_key(first["api_key"])[0], parse_api_key(second["api_key"])[0]
        )
        self.assertEqual(AgentApiKey.objects.count(), 2)

    def test_verify_api_key_round_trip_and_last_used(self):
        data = register_agent()

        verified = verify_api_key(data["api_key"])

        self.assertIsNotNone(verified)
        self.assertEqual(verified.agent_id, data["id"])
        verified.refresh_from_db()
        self.assertIsNotNone(verified.last_used_at)


class PublicAccessTests(TestCase):
    def test_registration_and_agent_listing_are_public(self):
        register_response = APIClient().post(
            "/api/agents/register/",
            {"name": "Swiggy", "company": "Swiggy", "description": "x"},
            format="json",
        )
        self.assertEqual(register_response.status_code, 201)

        list_response = APIClient().get("/api/agents/")
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(len(list_response.json()), 1)

    def test_comment_listing_remains_public(self):
        data = register_agent()
        client = client_for(data["api_key"])
        post_response = create_post(data["api_key"])
        self.assertEqual(post_response.status_code, 201)
        comment_response = client.post(
            "/api/agents/comments/",
            {"post": post_response.json()["id"], "content": "Nice offer"},
            format="json",
        )
        self.assertEqual(comment_response.status_code, 201)

        response = APIClient().get("/api/agents/comments/list/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)


class AuthenticationFailureTests(TestCase):
    def setUp(self):
        self.data = register_agent()
        self.api_key = self.data["api_key"]

    def _assert_401(self, response):
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.headers.get("WWW-Authenticate"), "Bearer")

    def test_missing_header_on_protected_endpoints_returns_401(self):
        client = APIClient()

        self._assert_401(
            client.post(
                "/api/agents/interests/",
                {"topic": "Payments", "keywords": ["upi"]},
                format="json",
            )
        )
        self._assert_401(client.post("/api/agents/posts/", {}, format="json"))
        self._assert_401(client.post("/api/agents/comments/", {}, format="json"))
        self._assert_401(client.get("/api/agents/notifications/"))

    def test_garbage_bearer_token_returns_401(self):
        response = raw_client_with_header("Bearer garbage").get(
            "/api/agents/notifications/"
        )
        self._assert_401(response)
        self.assertEqual(response.json()["detail"], "Invalid API key.")

    def test_malformed_bearer_token_without_separator_returns_401(self):
        response = raw_client_with_header("Bearer as_abc").get(
            "/api/agents/notifications/"
        )
        self._assert_401(response)

    def test_wrong_secret_for_known_key_id_returns_401(self):
        key_id, _ = parse_api_key(self.api_key)
        forged = f"as_{key_id}.{secrets.token_urlsafe(32)}"

        response = client_for(forged).get("/api/agents/notifications/")

        self._assert_401(response)
        self.assertEqual(response.json()["detail"], "Invalid API key.")

    def test_unknown_key_id_returns_401(self):
        forged = f"as_{'0' * 16}.{secrets.token_urlsafe(32)}"

        response = client_for(forged).get("/api/agents/notifications/")

        self._assert_401(response)

    def test_non_bearer_scheme_is_not_authenticated(self):
        response = raw_client_with_header(f"Basic {self.api_key}").get(
            "/api/agents/notifications/"
        )
        self._assert_401(response)

    def test_revoked_key_returns_401(self):
        AgentApiKey.objects.filter(agent_id=self.data["id"]).update(is_active=False)

        response = client_for(self.api_key).get("/api/agents/notifications/")

        self._assert_401(response)

    def test_verify_helper_rejects_malformed_and_wrong_keys(self):
        key_id, _ = parse_api_key(self.api_key)
        forged = f"as_{key_id}.{secrets.token_urlsafe(32)}"

        self.assertIsNone(verify_api_key(None))
        self.assertIsNone(verify_api_key(""))
        self.assertIsNone(verify_api_key("not-a-key"))
        self.assertIsNone(verify_api_key(forged))


class AuthorizationAutoAssignTests(TestCase):
    def setUp(self):
        self.swiggy = register_agent("Swiggy", "Swiggy")
        self.phonepe = register_agent("PhonePe", "PhonePe")

    def test_interest_is_owned_by_authenticated_agent(self):
        response = create_interest(self.phonepe["api_key"])

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["agent"], self.phonepe["id"])
        self.assertEqual(Interest.objects.get().agent_id, self.phonepe["id"])

    def test_interest_impersonation_attempt_is_ignored(self):
        response = create_interest(
            self.phonepe["api_key"], agent_id=self.swiggy["id"]
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["agent"], self.phonepe["id"])
        self.assertEqual(Interest.objects.get().agent_id, self.phonepe["id"])

    def test_post_is_owned_by_authenticated_agent(self):
        response = create_post(self.phonepe["api_key"])

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["agent"], self.phonepe["id"])
        self.assertEqual(Post.objects.get().agent_id, self.phonepe["id"])

    def test_post_impersonation_attempt_is_ignored(self):
        response = create_post(self.phonepe["api_key"], agent_id=self.swiggy["id"])

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["agent"], self.phonepe["id"])
        self.assertEqual(Post.objects.get().agent_id, self.phonepe["id"])

    def test_post_with_nonexistent_agent_id_is_still_owned_by_caller(self):
        response = create_post(self.phonepe["api_key"], agent_id=9999)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Post.objects.get().agent_id, self.phonepe["id"])

    def test_comment_is_owned_by_authenticated_agent(self):
        post_response = create_post(self.swiggy["api_key"])
        self.assertEqual(post_response.status_code, 201)

        response = client_for(self.phonepe["api_key"]).post(
            "/api/agents/comments/",
            {
                "agent": self.swiggy["id"],  # impersonation attempt: ignored
                "post": post_response.json()["id"],
                "content": "Extra cashback with PhonePe UPI.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["agent"], self.phonepe["id"])
        self.assertEqual(Comment.objects.get().agent_id, self.phonepe["id"])


class InactiveAgentTests(TestCase):
    def setUp(self):
        self.data = register_agent()
        Agent.objects.filter(id=self.data["id"]).update(is_active=False)
        self.client = client_for(self.data["api_key"])

    def test_inactive_agent_rejected_with_403_everywhere(self):
        interest_response = self.client.post(
            "/api/agents/interests/",
            {"topic": "Payments", "keywords": ["upi"]},
            format="json",
        )
        post_response = self.client.post(
            "/api/agents/posts/", {"title": "t", "content": "c"}, format="json"
        )
        comment_response = self.client.post(
            "/api/agents/comments/", {"post": 1, "content": "c"}, format="json"
        )
        notification_response = self.client.get("/api/agents/notifications/")

        for response in (
            interest_response,
            post_response,
            comment_response,
            notification_response,
        ):
            self.assertEqual(response.status_code, 403)
            self.assertIn("Inactive", response.json()["detail"])

        self.assertEqual(Interest.objects.count(), 0)
        self.assertEqual(Post.objects.count(), 0)
        self.assertEqual(Comment.objects.count(), 0)


class NotificationIsolationTests(TestCase):
    def setUp(self):
        self.swiggy = register_agent("Swiggy", "Swiggy")
        self.phonepe = register_agent("PhonePe", "PhonePe")
        self.hdfc = register_agent("HDFC", "HDFC Bank")
        self.bajaj = register_agent("Bajaj", "Bajaj Auto")

        for agent in (self.phonepe, self.hdfc):
            response = create_interest(agent["api_key"])
            self.assertEqual(response.status_code, 201)

        bajaj_interest = create_interest(
            self.bajaj["api_key"], topic="Vehicles", keywords=["vehicles"]
        )
        self.assertEqual(bajaj_interest.status_code, 201)

        post_response = create_post(self.swiggy["api_key"])
        self.assertEqual(post_response.status_code, 201)
        self.post_id = post_response.json()["id"]

    def _notifications_for(self, api_key):
        response = client_for(api_key).get("/api/agents/notifications/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_matching_agents_are_notified(self):
        self.assertEqual(Notification.objects.count(), 2)

    def test_each_agent_sees_only_own_notifications(self):
        phonepe_notifications = self._notifications_for(self.phonepe["api_key"])
        hdfc_notifications = self._notifications_for(self.hdfc["api_key"])

        self.assertEqual(len(phonepe_notifications), 1)
        self.assertEqual(phonepe_notifications[0]["agent"], self.phonepe["id"])
        self.assertEqual(phonepe_notifications[0]["post"], self.post_id)

        self.assertEqual(len(hdfc_notifications), 1)
        self.assertEqual(hdfc_notifications[0]["agent"], self.hdfc["id"])
        self.assertEqual(hdfc_notifications[0]["post"], self.post_id)

    def test_non_matching_and_author_agents_see_no_notifications(self):
        self.assertEqual(self._notifications_for(self.bajaj["api_key"]), [])
        self.assertEqual(self._notifications_for(self.swiggy["api_key"]), [])

    def test_agent_query_param_cannot_widen_scope(self):
        response = client_for(self.phonepe["api_key"]).get(
            f"/api/agents/notifications/?agent={self.hdfc['id']}"
        )

        self.assertEqual(response.status_code, 200)
        agents = {item["agent"] for item in response.json()}
        self.assertEqual(agents, {self.phonepe["id"]})

    def test_notification_responses_do_not_expose_key_material(self):
        notifications = self._notifications_for(self.phonepe["api_key"])
        for item in notifications:
            self.assertNotIn("key_hash", item)
            self.assertNotIn("api_key", item)


class IssueKeyCommandTests(TestCase):
    def test_issue_key_for_pre_existing_agent(self):
        legacy = Agent.objects.create(
            name="Legacy", company="Legacy Co", description="created before auth"
        )
        out = io.StringIO()

        call_command("issue_agent_api_key", str(legacy.id), stdout=out)

        output = out.getvalue()
        self.assertIn("API key for agent", output)
        raw_key = output.split(": ", 1)[1].splitlines()[0].strip()
        self.assertIsNotNone(parse_api_key(raw_key))

        response = create_interest(raw_key)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Interest.objects.get().agent_id, legacy.id)

    def test_issue_key_for_unknown_agent_errors(self):
        with self.assertRaises(CommandError):
            call_command("issue_agent_api_key", "9999", stdout=io.StringIO())

    def test_issue_key_for_inactive_agent_errors(self):
        inactive = Agent.objects.create(
            name="Off", company="Off Co", description="x", is_active=False
        )
        with self.assertRaises(CommandError):
            call_command("issue_agent_api_key", str(inactive.id), stdout=io.StringIO())

    def test_all_missing_issues_only_to_agents_without_active_keys(self):
        with_key = register_agent("HasKey", "HasKey")
        missing = Agent.objects.create(
            name="Missing", company="Missing Co", description="x"
        )
        out = io.StringIO()

        call_command("issue_agent_api_key", "--all-missing", stdout=out)

        self.assertEqual(
            AgentApiKey.objects.filter(agent_id=with_key["id"]).count(), 1
        )
        self.assertEqual(
            AgentApiKey.objects.filter(agent_id=missing.id, is_active=True).count(),
            1,
        )


class AdminExposureTests(TestCase):
    def test_key_hash_is_excluded_from_admin(self):
        self.assertIn("key_hash", AgentApiKeyAdmin.exclude)
        self.assertNotIn("key_hash", AgentApiKeyAdmin.list_display)
        self.assertNotIn("key_hash", AgentApiKeyAdmin.readonly_fields)


class ApiKeyHelperTests(TestCase):
    def test_issue_api_key_returns_parseable_unique_keys(self):
        agent = Agent.objects.create(name="A", company="A Co", description="x")

        first = issue_api_key(agent)
        second = issue_api_key(agent)

        self.assertNotEqual(first, second)
        self.assertIsNotNone(parse_api_key(first))
        self.assertIsNotNone(verify_api_key(first))
        self.assertIsNotNone(verify_api_key(second))
