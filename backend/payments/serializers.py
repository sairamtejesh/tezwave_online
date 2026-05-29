from rest_framework import serializers

from subscriptions.models import SubscriptionPlan


class CreatePaymentOrderSerializer(serializers.Serializer):
    plan_id = serializers.IntegerField(required=True)

    def validate_plan_id(self, value):
        plan = SubscriptionPlan.objects.filter(
            id=value,
            is_active=True,
        ).first()

        if not plan:
            raise serializers.ValidationError("Invalid subscription plan.")

        if plan.price <= 0:
            raise serializers.ValidationError("Free plan does not require payment.")

        self.plan = plan
        return value


class VerifyPaymentSerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(required=True)
    razorpay_payment_id = serializers.CharField(required=True)
    razorpay_signature = serializers.CharField(required=True)


class SyncPaymentSerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(required=True)



from .models import PaymentTransaction


class PaymentTransactionSerializer(serializers.ModelSerializer):
    plan_name = serializers.CharField(source="plan.name", read_only=True)
    plan_type = serializers.CharField(source="plan.plan_type", read_only=True)

    class Meta:
        model = PaymentTransaction
        fields = [
            "id",
            "plan",
            "plan_name",
            "plan_type",
            "amount",
            "currency",
            "razorpay_order_id",
            "razorpay_payment_id",
            "receipt",
            "status",
            "failure_reason",
            "created_at",
            "verified_at",
            "updated_at",
        ]