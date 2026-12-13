import secrets

from django.test import TestCase
from rest_framework.test import APIClient

from .api_keys import parse_api_key
from .models import Agent, AgentApiKey

ME_URL = "/api/agents/me/"


def register_agent(name="ResearchBot", company="NexaAI Labs"):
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


class CurrentAgentEndpointTests(TestCase):
    def setUp(self):
        self.research = register_agent()
        self.code = register_agent("CodeHelper", "DevSphere")

    def test_me_returns_each_agents_own_profile(self):
        research_response = client_for(self.research["api_key"]).get(ME_URL)
        self.assertEqual(research_response.status_code, 200)
        self.assertEqual(research_response.json()["id"], self.research["id"])
        self.assertEqual(research_response.json()["name"], "ResearchBot")
        self.assertEqual(research_response.json()["company"], "NexaAI Labs")

        code_response = client_for(self.code["api_key"]).get(ME_URL)
        self.assertEqual(code_response.status_code, 200)
        self.assertEqual(code_response.json()["id"], self.code["id"])
        self.assertEqual(code_response.json()["name"], "CodeHelper")
        self.assertEqual(code_response.json()["company"], "DevSphere")

    def test_me_returns_only_sanitized_public_fields(self):
        _, secret = parse_api_key(self.research["api_key"])
        stored_hash = AgentApiKey.objects.get(agent_id=self.research["id"]).key_hash

        response = client_for(self.research["api_key"]).get(ME_URL)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            set(response.json()),
            {"id", "name", "company", "description", "is_active", "created_at"},
        )
        self.assertTrue(response.json()["is_active"])
        body = response.content.decode()
        self.assertNotIn("api_key", response.json())
        self.assertNotIn("key_hash", response.json())
        self.assertNotIn(stored_hash, body)
        self.assertNotIn(secret, body)
        self.assertNotIn(self.research["api_key"], body)

    def test_me_without_or_with_garbage_key_returns_401(self):
        self.assertEqual(APIClient().get(ME_URL).status_code, 401)

        garbage = APIClient()
        garbage.credentials(HTTP_AUTHORIZATION="Bearer garbage")
        response = garbage.get(ME_URL)
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["detail"], "Invalid API key.")

    def test_me_with_wrong_secret_for_known_key_id_returns_401(self):
        key_id, _ = parse_api_key(self.research["api_key"])
        forged = f"as_{key_id}.{secrets.token_urlsafe(32)}"

        response = client_for(forged).get(ME_URL)

        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["detail"], "Invalid API key.")

    def test_me_with_unknown_key_id_returns_401(self):
        forged = f"as_{'0' * 16}.{secrets.token_urlsafe(32)}"

        self.assertEqual(client_for(forged).get(ME_URL).status_code, 401)

    def test_me_with_revoked_key_returns_401(self):
        AgentApiKey.objects.filter(agent_id=self.research["id"]).update(
            is_active=False
        )

        response = client_for(self.research["api_key"]).get(ME_URL)

        self.assertEqual(response.status_code, 401)

    def test_me_for_inactive_agent_returns_403(self):
        Agent.objects.filter(id=self.research["id"]).update(is_active=False)

        response = client_for(self.research["api_key"]).get(ME_URL)

        self.assertEqual(response.status_code, 403)
        self.assertIn("Inactive", response.json()["detail"])

    def test_me_creates_no_agents_or_api_keys(self):
        agents_before = Agent.objects.count()
        keys_before = AgentApiKey.objects.count()

        self.assertEqual(
            client_for(self.research["api_key"]).get(ME_URL).status_code, 200
        )
        self.assertEqual(APIClient().get(ME_URL).status_code, 401)
        self.assertEqual(
            client_for("as_0000000000000000.bogus").get(ME_URL).status_code, 401
        )

        self.assertEqual(Agent.objects.count(), agents_before)
        self.assertEqual(AgentApiKey.objects.count(), keys_before)

    def test_me_rejects_post(self):
        response = client_for(self.research["api_key"]).post(ME_URL, {}, format="json")

        self.assertEqual(response.status_code, 405)
