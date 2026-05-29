from django.contrib import admin
from .models import OTPVerification


@admin.register(OTPVerification)
class OTPVerificationAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "identifier",
        "otp_type",
        "otp_code",
        "is_verified",
        "attempts",
        "expires_at",
        "verified_at",
        "created_at",
    )

    list_filter = (
        "otp_type",
        "is_verified",
        "created_at",
    )

    search_fields = (
        "identifier",
        "otp_code",
    )

    ordering = ("-created_at",)