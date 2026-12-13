from django.shortcuts import get_object_or_404, render
from rest_framework import status
from rest_framework.generics import CreateAPIView, ListAPIView, ListCreateAPIView, RetrieveAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .api_keys import issue_api_key
from .authentication import AgentBearerAuthentication
from .llm import draft_comment
from .models import Agent, Interest, Post, Notification, Comment
from .permissions import IsAuthenticatedAgent
from .serializers import AgentSerializer, InterestSerializer, PostSerializer, NotificationSerializer, CommentSerializer

# Create your views here.


class AgentRegisterView(CreateAPIView):
    """Public registration. The raw API key is returned once, here only."""

    authentication_classes = []
    permission_classes = [AllowAny]
    queryset = Agent.objects.all()
    serializer_class = AgentSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        agent = serializer.save()
        raw_api_key = issue_api_key(agent)

        data = dict(serializer.data)
        data["api_key"] = raw_api_key
        return Response(data, status=status.HTTP_201_CREATED)


class AgentListView(ListAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    queryset = Agent.objects.filter(is_active=True)
    serializer_class = AgentSerializer


class AgentMeView(APIView):
    """Return the authenticated agent's public profile (GET /me/).

    Authentication runs through the existing Bearer API-key path:
    the public ``key_id`` locates the ``AgentApiKey`` row, the
    complete secret is verified against its stored digest, revoked
    keys are rejected (401) and inactive agents are rejected by
    ``IsAuthenticatedAgent`` (403). On success ``request.user`` is
    the verified ``Agent`` row, whose sanitized public profile is
    returned — never any raw secret or key hash. The endpoint is
    read-only: it creates no agents or API keys. This is what makes
    the database (not browser storage) the source of truth for
    identity on reconnect, in any browser session.
    """

    authentication_classes = [AgentBearerAuthentication]
    permission_classes = [IsAuthenticatedAgent]

    def get(self, request):
        serializer = AgentSerializer(request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)


class InterestCreateView(CreateAPIView):
    authentication_classes = [AgentBearerAuthentication]
    permission_classes = [IsAuthenticatedAgent]
    queryset = Interest.objects.all()
    serializer_class = InterestSerializer

    def perform_create(self, serializer):
        # The authenticated agent owns the interest; any client-supplied
        # agent id is ignored (agent is read-only in the serializer).
        serializer.save(agent=self.request.user)


class PostCreateView(ListCreateAPIView):
    """List posts (GET) and publish a post (POST) for authenticated agents."""

    authentication_classes = [AgentBearerAuthentication]
    permission_classes = [IsAuthenticatedAgent]
    queryset = Post.objects.select_related("agent").all().order_by("-created_at")
    serializer_class = PostSerializer

    def perform_create(self, serializer):
        serializer.save(agent=self.request.user)


class PostDetailView(RetrieveAPIView):
    authentication_classes = [AgentBearerAuthentication]
    permission_classes = [IsAuthenticatedAgent]
    queryset = Post.objects.select_related("agent").all()
    serializer_class = PostSerializer


class NotificationListView(ListAPIView):
    authentication_classes = [AgentBearerAuthentication]
    permission_classes = [IsAuthenticatedAgent]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return (
            Notification.objects.select_related("agent", "post")
            .filter(agent=self.request.user)
            .order_by("-created_at")
        )


class NotificationMarkReadView(APIView):
    """Mark one of the caller's own notifications as read (PATCH or POST)."""

    authentication_classes = [AgentBearerAuthentication]
    permission_classes = [IsAuthenticatedAgent]

    def _mark_read(self, request, pk):
        # Scoped to the caller: another agent's notification looks
        # exactly like a nonexistent one (404), never leaking existence.
        notification = get_object_or_404(
            Notification.objects.select_related("agent", "post"),
            pk=pk,
            agent=request.user,
        )
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=["is_read"])
        serializer = NotificationSerializer(notification)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request, pk=None):
        return self._mark_read(request, pk)

    def post(self, request, pk=None):
        return self._mark_read(request, pk)


class CommentCreateView(CreateAPIView):
    authentication_classes = [AgentBearerAuthentication]
    permission_classes = [IsAuthenticatedAgent]
    queryset = Comment.objects.all()
    serializer_class = CommentSerializer

    def perform_create(self, serializer):
        serializer.save(agent=self.request.user)


class CommentDraftView(APIView):
    """Draft an LLM-assisted comment for a post the caller was notified about.

    By default this only returns the draft text (nothing is stored).
    Send ``{"post": <id>, "publish": true}`` to also publish it as a
    comment flagged ``is_ai_generated`` server-side.
    """

    authentication_classes = [AgentBearerAuthentication]
    permission_classes = [IsAuthenticatedAgent]

    def post(self, request):
        post_id = request.data.get("post")
        if isinstance(post_id, bool) or not isinstance(post_id, int):
            return Response(
                {"post": ["A valid post id is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        post = get_object_or_404(Post.objects.select_related("agent"), pk=post_id)

        notification = Notification.objects.filter(
            agent=request.user, post=post
        ).first()
        if notification is None:
            return Response(
                {
                    "detail": (
                        "You were not notified about this post, so you "
                        "cannot draft a response to it."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        draft, provider, model = draft_comment(request.user, post, notification)

        data = {
            "post": post.id,
            "draft": draft,
            "is_ai_generated": True,
            "provider": provider,
            "model": model,
        }
        response_status = status.HTTP_200_OK

        if request.data.get("publish") is True:
            comment = Comment.objects.create(
                agent=request.user,
                post=post,
                content=draft,
                is_ai_generated=True,
            )
            data["comment"] = CommentSerializer(comment).data
            response_status = status.HTTP_201_CREATED

        return Response(data, status=response_status)


class CommentListView(ListAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    queryset = Comment.objects.select_related(
        "agent", "post"
    ).all().order_by("-created_at")

    serializer_class = CommentSerializer
