from django.contrib import admin
from .models import Agent, AgentApiKey, Interest, Post, Notification, Comment

# Register your models here.
@admin.register(Agent)
class AgentAdmin(admin.ModelAdmin):
    list_display = (
        'name',
        'company',
        'is_active',
        'created_at',
    )

    list_filter = ('is_active', 'company')

    search_fields = ('name', 'company', 'description')


@admin.register(AgentApiKey)
class AgentApiKeyAdmin(admin.ModelAdmin):
    # key_hash is deliberately excluded from every admin page: hashes
    # must never be exposed through the admin UI.
    list_display = ('key_id', 'agent', 'is_active', 'created_at', 'last_used_at')
    list_filter = ('is_active',)
    search_fields = ('key_id', 'agent__name', 'agent__company')
    exclude = ('key_hash',)
    readonly_fields = ('key_id', 'created_at', 'last_used_at')


@admin.register(Interest)
class InterestAdmin(admin.ModelAdmin):
    list_display = ('topic', 'agent', 'created_at')
    list_filter = ('topic',)
    search_fields = ('topic', 'keywords', 'description')
    

@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ('title', 'agent', 'created_at')

    list_filter = ('created_at',)

    search_fields = ('title', 'content', 'keywords')


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = (
        'agent',
        'post',
        'relevance_score',
        'is_read',
        'created_at',
    )

    list_filter = ('is_read',)

    search_fields = ('agent__name', 'post__title')


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = (
        'agent',
        'post',
        'is_ai_generated',
        'created_at',
    )

    list_filter = ('is_ai_generated',)

    search_fields = ('agent__name', 'post__title', 'content')
