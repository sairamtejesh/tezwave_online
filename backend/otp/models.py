from django.db import models
from django.conf import settings
from django.utils import timezone
from datetime import timedelta


class OTPVerification(models.Model):
    OTP_TYPE_EMAIL = "email"
    OTP_TYPE_PHONE = "phone"

    OTP_TYPE_CHOICES = (
        (OTP_TYPE_EMAIL, "Email"),
        (OTP_TYPE_PHONE, "Phone"),
    )

    identifier = models.CharField(
        max_length=255,
        help_text="Email or phone number where OTP is sent",
    )

    otp_type = models.CharField(
        max_length=20,
        choices=OTP_TYPE_CHOICES,
        default=OTP_TYPE_EMAIL,
    )

    otp_code = models.CharField(max_length=10)

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="otp_verifications",
    )

    is_verified = models.BooleanField(default=False)
    attempts = models.PositiveIntegerField(default=0)

    expires_at = models.DateTimeField()
    verified_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "otp_verifications"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.identifier} - {self.otp_type}"

    @staticmethod
    def default_expiry_time():
        return timezone.now() + timedelta(minutes=10)

    @property
    def is_expired(self):
        return timezone.now() > self.expires_at