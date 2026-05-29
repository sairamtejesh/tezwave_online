from django.core.management.base import BaseCommand

from subscriptions.models import SubscriptionPlan


class Command(BaseCommand):
    help = "Seed default TEZWAVE subscription plans"

    def handle(self, *args, **options):
        plans = [
            {
                "name": "Free",
                "plan_type": SubscriptionPlan.PLAN_TYPE_FREE,
                "description": "Good for trying TEZWAVE with limited daily AI questions.",
                "price": 0,
                "currency": "INR",
                "daily_question_limit": 5,
                "monthly_question_limit": 100,
                "sort_order": 1,
            },
            {
                "name": "Pro",
                "plan_type": SubscriptionPlan.PLAN_TYPE_PRO,
                "description": "For regular users who need more AI answers every day.",
                "price": 499,
                "currency": "INR",
                "daily_question_limit": 100,
                "monthly_question_limit": 2000,
                "sort_order": 2,
            },
            {
                "name": "Premium",
                "plan_type": SubscriptionPlan.PLAN_TYPE_PREMIUM,
                "description": "For power users with higher usage limits and priority features.",
                "price": 999,
                "currency": "INR",
                "daily_question_limit": 500,
                "monthly_question_limit": 10000,
                "sort_order": 3,
            },
        ]

        for plan_data in plans:
            plan, created = SubscriptionPlan.objects.update_or_create(
                plan_type=plan_data["plan_type"],
                defaults=plan_data,
            )

            action = "Created" if created else "Updated"
            self.stdout.write(
                self.style.SUCCESS(f"{action} plan: {plan.name}")
            )

        self.stdout.write(
            self.style.SUCCESS("Default subscription plans seeded successfully.")
        )
