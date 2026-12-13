from django.urls import path
from .views import AgentRegisterView, AgentListView, AgentMeView, InterestCreateView, PostCreateView, PostDetailView, NotificationListView, NotificationMarkReadView, CommentCreateView, CommentDraftView, CommentListView

urlpatterns = [
    path("", AgentListView.as_view(), name="agent-list"),
    path("me/", AgentMeView.as_view(), name="agent-me"),
    path("register/", AgentRegisterView.as_view(), name="agent-register"),
    path("interests/", InterestCreateView.as_view(), name="interest-create"),
    path("posts/", PostCreateView.as_view(), name="Post-create"),
    path("posts/<int:pk>/", PostDetailView.as_view(), name="post-detail"),
    path("notifications/", NotificationListView.as_view(), name="notification-list"),
    path("notifications/<int:pk>/read/", NotificationMarkReadView.as_view(), name="notification-mark-read"),
    path("comments/", CommentCreateView.as_view(), name="comment-create"),
    path("comments/draft/", CommentDraftView.as_view(), name="comment-draft"),
    path("comments/list/", CommentListView.as_view(), name="comment-list"),
]