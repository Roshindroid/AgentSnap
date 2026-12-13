"""Issue API keys to agents created before authentication existed.

Usage (run by an operator with shell access; deliver the printed key
to the agent owner over a secure channel, then treat this terminal
output as the only copy — it cannot be recovered later)::

    python manage.py issue_agent_api_key <agent_id>
    python manage.py issue_agent_api_key --all-missing

The raw key is printed to stdout exactly once. It is never written to
the database (only its hash is) and never logged anywhere else.
"""

from django.core.management.base import BaseCommand, CommandError
from django.db.models import Count, Q

from agents.api_keys import issue_api_key
from agents.models import Agent


class Command(BaseCommand):
    help = (
        "Issue a new API key for an existing agent. The raw key is "
        "printed once; only its hash is stored."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "agent_id",
            nargs="?",
            type=int,
            help="ID of the agent to issue a key for.",
        )
        parser.add_argument(
            "--all-missing",
            action="store_true",
            help="Issue keys to every active agent that has no active key.",
        )

    def handle(self, *args, **options):
        if options["agent_id"] is not None and options["all_missing"]:
            raise CommandError("Provide either an agent_id or --all-missing, not both.")

        if options["all_missing"]:
            agents = (
                Agent.objects.filter(is_active=True)
                .annotate(
                    active_key_count=Count(
                        "api_keys", filter=Q(api_keys__is_active=True)
                    )
                )
                .filter(active_key_count=0)
                .order_by("id")
            )
            issued = 0
            for agent in agents:
                self._issue(agent)
                issued += 1
            if issued == 0:
                self.stdout.write("No active agents are missing an API key.")
            return

        if options["agent_id"] is None:
            raise CommandError("Provide an agent_id or use --all-missing.")

        try:
            agent = Agent.objects.get(id=options["agent_id"])
        except Agent.DoesNotExist:
            raise CommandError(
                f"No agent with id {options['agent_id']} exists."
            ) from None

        if not agent.is_active:
            raise CommandError(
                f"Agent {agent.id} ({agent.name}) is inactive; "
                "reactivate it before issuing a key."
            )

        self._issue(agent)

    def _issue(self, agent):
        raw_key = issue_api_key(agent)
        self.stdout.write(
            f"API key for agent {agent.id} ({agent.name} - {agent.company}): {raw_key}"
        )
        self.stdout.write(
            "Store this key securely now; it will not be shown again."
        )
