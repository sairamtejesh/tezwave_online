from django.conf import settings
from django.db import models
from django.utils import timezone


class SubscriptionPlan(models.Model):
    PLAN_TYPE_FREE = "free"
    PLAN_TYPE_PRO = "pro"
    PLAN_TYPE_PREMIUM = "premium"

    PLAN_TYPE_CHOICES = (
        (PLAN_TYPE_FREE, "Free"),
        (PLAN_TYPE_PRO, "Pro"),
        (PLAN_TYPE_PREMIUM, "Premium"),
    )

    name = models.CharField(max_length=100)
    plan_type = models.CharField(
        max_length=30,
        choices=PLAN_TYPE_CHOICES,
        unique=True,
    )

    description = models.TextField(blank=True, null=True)

    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        help_text="Plan price in INR",
    )

    currency = models.CharField(max_length=10, default="INR")

    daily_question_limit = models.PositiveIntegerField(
        default=5,
        help_text="How many AI questions user can ask per day",
    )

    monthly_question_limit = models.PositiveIntegerField(
        default=100,
        help_text="How many AI questions user can ask per month",
    )

    is_active = models.BooleanField(default=True)

    sort_order = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "subscription_plans"
        ordering = ["sort_order", "price"]

    def __str__(self):
        return f"{self.name} - {self.currency} {self.price}"


class UserSubscription(models.Model):
    STATUS_ACTIVE = "active"
    STATUS_EXPIRED = "expired"
    STATUS_CANCELLED = "cancelled"
    STATUS_PENDING = "pending"

    STATUS_CHOICES = (
        (STATUS_ACTIVE, "Active"),
        (STATUS_EXPIRED, "Expired"),
        (STATUS_CANCELLED, "Cancelled"),
        (STATUS_PENDING, "Pending"),
    )

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="subscription",
    )

    plan = models.ForeignKey(
        SubscriptionPlan,
        on_delete=models.PROTECT,
        related_name="user_subscriptions",
    )

    status = models.CharField(
        max_length=30,
        choices=STATUS_CHOICES,
        default=STATUS_ACTIVE,
    )

    start_date = models.DateTimeField(default=timezone.now)
    end_date = models.DateTimeField(null=True, blank=True)

    auto_renew = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "user_subscriptions"

    def __str__(self):
        return f"{self.user.email} - {self.plan.name}"

    @property
    def is_active(self):
        if self.status != self.STATUS_ACTIVE:
            return False

        if self.end_date and timezone.now() > self.end_date:
            return False

        return True