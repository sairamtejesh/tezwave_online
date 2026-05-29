from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.authtoken.models import Token

from otp.models import OTPVerification
from otp.views import generate_otp, USE_DEFAULT_OTP

from subscriptions.models import UserSubscription
from subscriptions.serializers import UserSubscriptionSerializer

from .serializers import (
    SignupSerializer,
    LoginSerializer,
    ForgotPasswordSerializer,
    ResetPasswordSerializer,
    UserProfileSerializer,
)


class SignupAPIView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = SignupSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Signup failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)

        subscription = (
        UserSubscription.objects.filter(user=user)
        .select_related("plan")
        .first()
)
        return Response(
    {
        "success": True,
        "message": "Signup completed successfully.",
        "data": {
            "token": token.key,
            "user": UserProfileSerializer(user).data,
            "subscription": (
                UserSubscriptionSerializer(subscription).data
                if subscription
                else None
            ),
        },
    },
    status=status.HTTP_201_CREATED,
)


class LoginAPIView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Login failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data["user"]
        token, _ = Token.objects.get_or_create(user=user)

        subscription = (
        UserSubscription.objects.filter(user=user)
        .select_related("plan")
        .first()
)
        return Response(
    {
        "success": True,
        "message": "Login successful.",
        "data": {
            "token": token.key,
            "user": UserProfileSerializer(user).data,
            "subscription": (
                UserSubscriptionSerializer(subscription).data
                if subscription
                else None
            ),
        },
    },
    status=status.HTTP_200_OK,
)


class LogoutAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()

        return Response(
            {
                "success": True,
                "message": "Logout successful.",
            },
            status=status.HTTP_200_OK,
        )


class MeAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "success": True,
                "message": "User profile fetched successfully.",
                "data": {
                    "user": UserProfileSerializer(request.user).data,
                },
            },
            status=status.HTTP_200_OK,
        )


class ForgotPasswordAPIView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Forgot password failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        email = serializer.validated_data["email"]
        otp_code = generate_otp()

        OTPVerification.objects.filter(
            identifier=email,
            otp_type="email",
            is_verified=False,
        ).update(expires_at=timezone.now())

        otp = OTPVerification.objects.create(
            identifier=email,
            otp_type="email",
            otp_code=otp_code,
            expires_at=OTPVerification.default_expiry_time(),
        )

        return Response(
            {
                "success": True,
                "message": "Password reset OTP sent successfully.",
                "data": {
                    "email": email,
                    "expires_at": otp.expires_at,
                    "dev_otp": otp_code if USE_DEFAULT_OTP else None,
                },
            },
            status=status.HTTP_200_OK,
        )


class ResetPasswordAPIView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Reset password failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data["user"]
        new_password = serializer.validated_data["new_password"]

        user.set_password(new_password)
        user.save(update_fields=["password"])

        # Delete old login tokens after password reset
        Token.objects.filter(user=user).delete()

        return Response(
            {
                "success": True,
                "message": "Password reset successfully. Please login again.",
            },
            status=status.HTTP_200_OK,
        )
