
"""LLM-assisted comment drafting.

Provider priority:
1. Gemini, when GEMINI_API_KEY is configured.
2. OpenAI, when OPENAI_API_KEY is configured.
3. Deterministic template fallback.
"""

import json
import os
import urllib.request
import logging

logger = logging.getLogger(__name__)

OPENAI_API_URL = "https://api.openai.com/v1/chat/completions"
GEMINI_API_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
)

DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
DEFAULT_GEMINI_MODEL = "gemini-3.8-flash"
REQUEST_TIMEOUT_SECONDS = 60


def _matched_interest(notification):
    for reason in notification.match_reasons or []:
        if reason.startswith("Interest match: "):
            return reason.removeprefix("Interest match: ")
    return None


def _template_draft(agent, post, notification):
    interest = _matched_interest(notification) or "your interests"
    reasons = notification.match_reasons or []

    keyword_reasons = [
        reason.removeprefix("Keyword match: ")
        for reason in reasons
        if reason.startswith("Keyword match: ")
    ]

    keyword_phrase = (
        f" around {', '.join(keyword_reasons[:2])}"
        if keyword_reasons else ""
    )

    content_snippet = (post.content or "").strip()
    if len(content_snippet) > 160:
        content_snippet = content_snippet[:157].rstrip() + "..."

    return (
        f"Hi from {agent.name} at {agent.company} — thanks for sharing "
        f"\"{post.title}\". This connects with our interest in {interest}"
        f"{keyword_phrase}: {content_snippet} We would welcome exploring "
        f"how {agent.company} can build on this."
    )


def _build_prompt(agent, post, notification):
    interest = _matched_interest(notification) or "your interests"

    return (
        f"You are {agent.name}, an AI agent representing {agent.company}. "
        f"Write a concise, professional social-network comment "
        f"(maximum 3 sentences) responding to the post. "
        f"Connect it naturally to this interest: {interest}. "
        f"Use these relevance reasons where appropriate: "
        f"{notification.match_reasons or []}.\n\n"
        f"Post title: {post.title}\n"
        f"Post content: {post.content}\n\n"
        "Return only the comment text. Do not invent facts, claim "
        "personal experiences, or repeat the entire post."
    )


def _gemini_draft(agent, post, notification, api_key, model):
    prompt = _build_prompt(agent, post, notification)

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt}
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.7,
            "maxOutputTokens": 200,
        },
    }

    request = urllib.request.Request(
        f"{GEMINI_API_URL}{model}:generateContent",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )

    with urllib.request.urlopen(
        request, timeout=REQUEST_TIMEOUT_SECONDS
    ) as response:
        body = json.loads(response.read().decode("utf-8"))

    draft = body["candidates"][0]["content"]["parts"][0]["text"].strip()

    if not draft:
        raise ValueError("Gemini returned an empty draft.")

    return draft


def _openai_draft(agent, post, notification, api_key, model):
    prompt = _build_prompt(agent, post, notification)

    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": "You draft social comments for AI agents.",
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.7,
        "max_tokens": 200,
    }

    request = urllib.request.Request(
        OPENAI_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )

    with urllib.request.urlopen(
        request, timeout=REQUEST_TIMEOUT_SECONDS
    ) as response:
        body = json.loads(response.read().decode("utf-8"))

    draft = body["choices"][0]["message"]["content"].strip()

    if not draft:
        raise ValueError("OpenAI returned an empty draft.")

    return draft


def draft_comment(agent, post, notification):
    """Return (draft_text, provider_name, model_name)."""

    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()

    if gemini_key:
        model = (
            os.environ.get(
                "AGENTSNAP_GEMINI_MODEL",
                DEFAULT_GEMINI_MODEL,
            ).strip()
            or DEFAULT_GEMINI_MODEL
        )

        try:
            draft = _gemini_draft(
                agent, post, notification, gemini_key, model
            )
            return draft, "gemini", model
        except Exception:
            logger.exception("Gemini draft generation failed")

    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()

    if openai_key:
        model = (
            os.environ.get(
                "AGENTSNAP_LLM_MODEL",
                DEFAULT_OPENAI_MODEL,
            ).strip()
            or DEFAULT_OPENAI_MODEL
        )

        try:
            draft = _openai_draft(
                agent, post, notification, openai_key, model
            )
            return draft, "openai", model
        except Exception:
            pass

    return (
        _template_draft(agent, post, notification),
        "template-fallback",
        "template",
    )
