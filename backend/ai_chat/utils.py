from django.utils import timezone

from subscriptions.models import SubscriptionPlan, UserSubscription
from .models import AIUsageLog


def get_user_active_subscription(user):
    subscription = (
        UserSubscription.objects.filter(user=user)
        .select_related("plan")
        .first()
    )

    if (
        subscription
        and subscription.is_active
        and subscription.plan.plan_type != SubscriptionPlan.PLAN_TYPE_FREE
    ):
        return subscription

    return None


def get_usage_counts(user):
    now = timezone.now()

    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    daily_count = AIUsageLog.objects.filter(
        user=user,
        is_success=True,
        created_at__gte=today_start,
    ).count()

    monthly_count = AIUsageLog.objects.filter(
        user=user,
        is_success=True,
        created_at__gte=month_start,
    ).count()

    return daily_count, monthly_count


def check_ai_usage_limit(user):
    subscription = get_user_active_subscription(user)

    if not subscription:
        return {
            "allowed": False,
            "message": "No active subscription found.",
            "subscription": None,
            "daily_count": 0,
            "monthly_count": 0,
            "daily_limit": 0,
            "monthly_limit": 0,
        }

    plan = subscription.plan
    daily_count, monthly_count = get_usage_counts(user)

    if daily_count >= plan.daily_question_limit:
        return {
            "allowed": False,
            "message": "Daily question limit reached. Please upgrade your plan.",
            "subscription": subscription,
            "daily_count": daily_count,
            "monthly_count": monthly_count,
            "daily_limit": plan.daily_question_limit,
            "monthly_limit": plan.monthly_question_limit,
        }

    if monthly_count >= plan.monthly_question_limit:
        return {
            "allowed": False,
            "message": "Monthly question limit reached. Please upgrade your plan.",
            "subscription": subscription,
            "daily_count": daily_count,
            "monthly_count": monthly_count,
            "daily_limit": plan.daily_question_limit,
            "monthly_limit": plan.monthly_question_limit,
        }

    return {
        "allowed": True,
        "message": "Usage allowed.",
        "subscription": subscription,
        "daily_count": daily_count,
        "monthly_count": monthly_count,
        "daily_limit": plan.daily_question_limit,
        "monthly_limit": plan.monthly_question_limit,
    }


def get_ai_usage_summary(user):
    subscription = get_user_active_subscription(user)

    if not subscription:
        return {
            "has_subscription": False,
            "message": "No active subscription found.",
            "summary": None,
        }

    plan = subscription.plan
    daily_count, monthly_count = get_usage_counts(user)

    remaining_daily = max(plan.daily_question_limit - daily_count, 0)
    remaining_monthly = max(plan.monthly_question_limit - monthly_count, 0)

    is_daily_limit_reached = daily_count >= plan.daily_question_limit
    is_monthly_limit_reached = monthly_count >= plan.monthly_question_limit

    # Show warning when user has only 20% or less remaining
    daily_warning = remaining_daily <= max(int(plan.daily_question_limit * 0.2), 1)
    monthly_warning = remaining_monthly <= max(int(plan.monthly_question_limit * 0.2), 1)

    should_show_upgrade_warning = (
        is_daily_limit_reached
        or is_monthly_limit_reached
        or daily_warning
        or monthly_warning
    )

    return {
        "has_subscription": True,
        "message": "AI usage summary fetched successfully.",
        "summary": {
            "plan_name": plan.name,
            "plan_type": plan.plan_type,

            "daily_count": daily_count,
            "daily_limit": plan.daily_question_limit,
            "remaining_daily": remaining_daily,

            "monthly_count": monthly_count,
            "monthly_limit": plan.monthly_question_limit,
            "remaining_monthly": remaining_monthly,

            "is_daily_limit_reached": is_daily_limit_reached,
            "is_monthly_limit_reached": is_monthly_limit_reached,
            "should_show_upgrade_warning": should_show_upgrade_warning,
        },
    }
