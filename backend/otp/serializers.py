from rest_framework import serializers


class SendOTPSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=True)
    otp_type = serializers.ChoiceField(
        choices=["email", "phone"],
        default="email",
    )


class VerifyOTPSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=True)
    otp_code = serializers.CharField(required=True, max_length=10)
    otp_type = serializers.ChoiceField(
        choices=["email", "phone"],
        default="email",
    )