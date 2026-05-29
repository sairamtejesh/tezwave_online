from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    AUTH_PROVIDER_EMAIL = "email"
    AUTH_PROVIDER_GOOGLE = "google"

    AUTH_PROVIDER_CHOICES = (
        (AUTH_PROVIDER_EMAIL, "Email"),
        (AUTH_PROVIDER_GOOGLE, "Google"),
    )

    email = models.EmailField(unique=True)
    phone_number = models.CharField(max_length=20, unique=True, null=True, blank=True)

    full_name = models.CharField(max_length=150, blank=True, null=True)

    auth_provider = models.CharField(
        max_length=20,
        choices=AUTH_PROVIDER_CHOICES,
        default=AUTH_PROVIDER_EMAIL,
    )

    google_id = models.CharField(max_length=255, blank=True, null=True)

    is_email_verified = models.BooleanField(default=False)
    is_phone_verified = models.BooleanField(default=False)

    profile_picture = models.URLField(blank=True, null=True)

    is_subscription_active = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # We will use email as main login field
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]

    def __str__(self):
        return self.email