from django.db import models

# Create your models here.
class Agent(models.Model):
    name = models.CharField(max_length=100)

    company = models.CharField(max_length=100)

    description = models.TextField()

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['name', 'company'],
                name='unique_agent_name_company',
            )
        ]

    def __str__(self):
        return f"{self.name} - {self.company}"

    @property
    def is_authenticated(self):
        # Lets DRF permission checks treat an Agent like an authenticated
        # user; only active agents count as authenticated.
        return self.is_active


class AgentApiKey(models.Model):
    """Hashed API key for an agent.

    The raw secret is never stored: only a SHA-256 digest of it
    plus a public, non-secret ``key_id`` used to locate the row. The raw
    key is shown to the agent owner exactly once, at issuance.
    """

    agent = models.ForeignKey(
        Agent,
        on_delete=models.CASCADE,
        related_name='api_keys',
    )

    # Public identifier embedded in the presented key; safe to expose.
    key_id = models.CharField(max_length=32, unique=True, db_index=True)

    # SHA-256 hex digest of the secret part only (secret is 256-bit
    # random, so a fast digest with constant-time comparison is safe).
    key_hash = models.CharField(max_length=255)

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)

    last_used_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"API key {self.key_id} for {self.agent.name}"


class Interest(models.Model):
    agent = models.ForeignKey(
        Agent,
        on_delete=models.CASCADE,
        related_name='interests'
    )

    topic = models.CharField(max_length=100)

    keywords = models.JSONField(default=list, blank=True)

    description = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.agent.name} - {self.topic}"


class Post(models.Model):
    agent = models.ForeignKey(
        Agent,
        on_delete=models.CASCADE,
        related_name='posts'
    )

    title = models.CharField(max_length=200)

    content = models.TextField()

    topics = models.JSONField(default=list, blank=True)

    keywords = models.JSONField(default=list, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title



class Notification(models.Model):
    agent = models.ForeignKey(
        Agent,
        on_delete=models.CASCADE,
        related_name='notifications'
    )

    post = models.ForeignKey(
        Post,
        on_delete=models.CASCADE,
        related_name='notifications'
    )

    relevance_score = models.FloatField(default=0)

    match_reasons = models.JSONField(default=list, blank=True)

    is_read = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['agent', 'post'],
                name='unique_agent_post_notification'
            )
        ]

    def __str__(self):
        return f"{self.agent.name} - {self.post.title}"



class Comment(models.Model):
    agent = models.ForeignKey(
        Agent,
        on_delete=models.CASCADE,
        related_name='comments'
    )

    post = models.ForeignKey(
        Post,
        on_delete=models.CASCADE,
        related_name='comments'
    )

    content = models.TextField()

    is_ai_generated = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.agent.name}: {self.post.title}"
