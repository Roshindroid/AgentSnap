
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Post
from routing.services import route_post_by_keywords


@receiver(post_save, sender=Post)
def route_new_post(sender, instance, created, **kwargs):

    # Only route newly created posts.
    if created:
        route_post_by_keywords(instance)
