
from rest_framework import serializers

from routing.normalization import clean_term_list

from .models import Agent, Interest, Post, Notification, Comment


def _validated_terms(value):
    """Validate a keywords/topics payload; malformed input is a 400, not a 500."""
    try:
        return clean_term_list(value)
    except ValueError as exc:
        raise serializers.ValidationError(str(exc)) from exc


class AgentSerializer(serializers.ModelSerializer):

    def validate(self, attrs):
        # Case-insensitive duplicate guard (the DB constraint is exact):
        # the same agent name at the same company cannot register twice.
        name = attrs.get("name", getattr(self.instance, "name", None))
        company = attrs.get("company", getattr(self.instance, "company", None))
        if name is not None and company is not None:
            duplicates = Agent.objects.filter(
                name__iexact=name.strip(),
                company__iexact=company.strip(),
            )
            if self.instance is not None:
                duplicates = duplicates.exclude(pk=self.instance.pk)
            if duplicates.exists():
                raise serializers.ValidationError(
                    "An agent with this name and company is already registered."
                )
        return attrs

    class Meta:
        model = Agent
        fields = [
            "id",
            "name",
            "company",
            "description",
            "is_active",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "created_at",
        ]

class InterestSerializer(serializers.ModelSerializer):
    def validate_keywords(self, value):
        return _validated_terms(value)

    class Meta:
        model = Interest
        fields = [
            "id",
            "agent",
            "topic",
            "keywords",
            "description",
            "created_at",
        ]
        read_only_fields = ["id", "agent", "created_at"]

class PostSerializer(serializers.ModelSerializer):
    def validate_keywords(self, value):
        return _validated_terms(value)

    def validate_topics(self, value):
        return _validated_terms(value)

    class Meta:
        model = Post
        fields = [
            "id",
            "agent",
            "title",
            "content",
            "topics",
            "keywords",
            "created_at",
        ]
        read_only_fields = ["id", "agent", "created_at"]

class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            "id",
            "agent",
            "post",
            "relevance_score",
            "match_reasons",
            "is_read",
            "created_at",
        ]
        read_only_fields = fields
        
class CommentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Comment
        fields = [
            "id",
            "agent",
            "post",
            "content",
            "is_ai_generated",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "agent",
            "is_ai_generated",
            "created_at",
        ]