from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    model = User

    list_display = (
        "id",
        "email",
        "username",
        "full_name",
        "phone_number",
        "auth_provider",
        "is_email_verified",
        "is_phone_verified",
        "is_subscription_active",
        "is_staff",
        "is_active",
        "created_at",
    )

    list_filter = (
        "auth_provider",
        "is_email_verified",
        "is_phone_verified",
        "is_subscription_active",
        "is_staff",
        "is_active",
    )

    search_fields = (
        "email",
        "username",
        "full_name",
        "phone_number",
    )

    ordering = ("-created_at",)

    fieldsets = UserAdmin.fieldsets + (
        (
            "TEZWAVE User Details",
            {
                "fields": (
                    "phone_number",
                    "full_name",
                    "auth_provider",
                    "google_id",
                    "is_email_verified",
                    "is_phone_verified",
                    "profile_picture",
                    "is_subscription_active",
                )
            },
        ),
    )
