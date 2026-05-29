from django.utils import timezone
from rest_framework import serializers
from django.contrib.auth import get_user_model, authenticate

from otp.models import OTPVerification


User = get_user_model()


class SignupSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    full_name = serializers.CharField(required=True, max_length=150)
    password = serializers.CharField(required=True, write_only=True, min_length=6)
    phone_number = serializers.CharField(required=False, allow_blank=True, allow_null=True)

    def validate_email(self, value):
        email = value.strip().lower()

        if User.objects.filter(email=email).exists():
            raise serializers.ValidationError("User already exists with this email.")

        otp_verified = OTPVerification.objects.filter(
            identifier=email,
            otp_type="email",
            is_verified=True,
        ).exists()

        if not otp_verified:
            raise serializers.ValidationError("Email OTP is not verified.")

        return email

    def validate_phone_number(self, value):
        if not value:
            return value

        phone_number = value.strip()

        if User.objects.filter(phone_number=phone_number).exists():
            raise serializers.ValidationError("User already exists with this phone number.")

        return phone_number

    def create(self, validated_data):
        email = validated_data["email"]
        full_name = validated_data["full_name"]
        password = validated_data["password"]
        phone_number = validated_data.get("phone_number")

        username = email.split("@")[0]

    # Make username unique
        base_username = username
        counter = 1
        while User.objects.filter(username=username).exists():
            username = f"{base_username}{counter}"
            counter += 1

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            full_name=full_name,
            phone_number=phone_number or None,
            is_email_verified=True,
            is_subscription_active=False,
        )

        return user
    


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    password = serializers.CharField(required=True, write_only=True)

    def validate(self, attrs):
        email = attrs.get("email", "").strip().lower()
        password = attrs.get("password")

        user = authenticate(
            username=email,
            password=password,
        )

        if not user:
            raise serializers.ValidationError("Invalid email or password.")

        if not user.is_active:
            raise serializers.ValidationError("User account is inactive.")

        attrs["user"] = user
        return attrs




class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "username",
            "full_name",
            "phone_number",
            "auth_provider",
            "is_email_verified",
            "is_phone_verified",
            "is_subscription_active",
            "profile_picture",
            "created_at",
        ]


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)

    def validate_email(self, value):
        email = value.strip().lower()

        if not User.objects.filter(email=email).exists():
            raise serializers.ValidationError("User not found with this email.")

        return email


class ResetPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    otp_code = serializers.CharField(required=True, max_length=10)
    new_password = serializers.CharField(required=True, write_only=True, min_length=6)

    def validate_email(self, value):
        email = value.strip().lower()

        if not User.objects.filter(email=email).exists():
            raise serializers.ValidationError("User not found with this email.")

        return email

    def validate(self, attrs):
        email = attrs["email"]
        otp_code = attrs["otp_code"].strip()

        otp = (
            OTPVerification.objects.filter(
                identifier=email,
                otp_type="email",
                is_verified=False,
            )
            .order_by("-created_at")
            .first()
        )

        if not otp:
            raise serializers.ValidationError("OTP not found. Please request a new OTP.")

        if otp.is_expired:
            raise serializers.ValidationError("OTP expired. Please request a new OTP.")

        if otp.attempts >= 5:
            raise serializers.ValidationError(
                "Maximum OTP attempts exceeded. Please request a new OTP."
            )

        otp.attempts += 1

        if otp.otp_code != otp_code:
            otp.save(update_fields=["attempts"])
            raise serializers.ValidationError("Invalid OTP.")

        otp.is_verified = True
        otp.verified_at = timezone.now()
        otp.save(update_fields=["is_verified", "verified_at", "attempts"])

        attrs["user"] = User.objects.get(email=email)
        return attrs
