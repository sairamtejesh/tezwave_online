from django.contrib import admin

from .models import SubscriptionPlan, UserSubscription


@admin.register(SubscriptionPlan)
class SubscriptionPlanAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "plan_type",
        "price",
        "currency",
        "daily_question_limit",
        "monthly_question_limit",
        "is_active",
        "sort_order",
        "created_at",
    )

    list_filter = (
        "plan_type",
        "is_active",
        "currency",
    )

    search_fields = (
        "name",
        "plan_type",
    )

    ordering = ("sort_order", "price")


@admin.register(UserSubscription)
class UserSubscriptionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "plan",
        "status",
        "start_date",
        "end_date",
        "auto_renew",
        "created_at",
    )

    list_filter = (
        "status",
        "plan",
        "auto_renew",
    )

    search_fields = (
        "user__email",
        "plan__name",
    )

    ordering = ("-created_at",)