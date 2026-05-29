from django.contrib import admin

from .models import PaymentTransaction


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "plan",
        "amount",
        "currency",
        "razorpay_order_id",
        "razorpay_payment_id",
        "status",
        "created_at",
        "verified_at",
    )

    list_filter = (
        "status",
        "currency",
        "plan",
        "created_at",
    )

    search_fields = (
        "user__email",
        "razorpay_order_id",
        "razorpay_payment_id",
        "receipt",
    )

    readonly_fields = (
        "raw_order_response",
        "raw_payment_response",
        "created_at",
        "verified_at",
        "updated_at",
    )

    ordering = ("-created_at",)