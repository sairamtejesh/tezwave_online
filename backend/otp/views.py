import random

from django.conf import settings
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from .models import OTPVerification
from .serializers import SendOTPSerializer, VerifyOTPSerializer


USE_DEFAULT_OTP = getattr(settings, "OTP_USE_DEFAULT", False)
DEFAULT_OTP = getattr(settings, "OTP_DEFAULT_CODE", "123456")


def generate_otp():
    if USE_DEFAULT_OTP:
        return DEFAULT_OTP

    return str(random.randint(100000, 999999))


class SendOTPAPIView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = SendOTPSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Invalid request data.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        identifier = serializer.validated_data["identifier"].strip().lower()
        otp_type = serializer.validated_data["otp_type"]

        otp_code = generate_otp()

        # expire older unverified OTPs for same identifier/type
        OTPVerification.objects.filter(
            identifier=identifier,
            otp_type=otp_type,
            is_verified=False,
        ).update(expires_at=timezone.now())

        otp = OTPVerification.objects.create(
            identifier=identifier,
            otp_type=otp_type,
            otp_code=otp_code,
            expires_at=OTPVerification.default_expiry_time(),
        )

        return Response(
            {
                "success": True,
                "message": "OTP sent successfully.",
                "data": {
                    "identifier": identifier,
                    "otp_type": otp_type,
                    "expires_at": otp.expires_at,
                    "dev_otp": otp_code if USE_DEFAULT_OTP else None,
                },
            },
            status=status.HTTP_200_OK,
        )


class VerifyOTPAPIView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Invalid request data.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        identifier = serializer.validated_data["identifier"].strip().lower()
        otp_type = serializer.validated_data["otp_type"]
        otp_code = serializer.validated_data["otp_code"].strip()

        otp = (
            OTPVerification.objects.filter(
                identifier=identifier,
                otp_type=otp_type,
                is_verified=False,
            )
            .order_by("-created_at")
            .first()
        )

        if not otp:
            return Response(
                {
                    "success": False,
                    "message": "OTP not found. Please request a new OTP.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if otp.is_expired:
            return Response(
                {
                    "success": False,
                    "message": "OTP expired. Please request a new OTP.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if otp.attempts >= 5:
            return Response(
                {
                    "success": False,
                    "message": "Maximum OTP attempts exceeded. Please request a new OTP.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp.attempts += 1

        if otp.otp_code != otp_code:
            otp.save(update_fields=["attempts"])
            return Response(
                {
                    "success": False,
                    "message": "Invalid OTP.",
                    "attempts": otp.attempts,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp.is_verified = True
        otp.verified_at = timezone.now()
        otp.save(update_fields=["is_verified", "verified_at", "attempts"])

        return Response(
            {
                "success": True,
                "message": "OTP verified successfully.",
                "data": {
                    "identifier": identifier,
                    "otp_type": otp_type,
                    "verified_at": otp.verified_at,
                },
            },
            status=status.HTTP_200_OK,
        )
