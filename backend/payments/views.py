import uuid
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from subscriptions.models import UserSubscription
from subscriptions.serializers import UserSubscriptionSerializer

from .models import PaymentTransaction
from .serializers import (
    CreatePaymentOrderSerializer,
    VerifyPaymentSerializer,
    SyncPaymentSerializer,
    PaymentTransactionSerializer,
)
from .services import (
    create_razorpay_order,
    is_razorpay_configured,
    verify_razorpay_signature,
    fetch_razorpay_order_payments,
)


def activate_user_subscription_from_payment(user, payment):
    start_date = timezone.now()
    end_date = start_date + timedelta(days=30)

    subscription, _ = UserSubscription.objects.update_or_create(
        user=user,
        defaults={
            "plan": payment.plan,
            "status": UserSubscription.STATUS_ACTIVE,
            "start_date": start_date,
            "end_date": end_date,
            "auto_renew": False,
        },
    )

    user.is_subscription_active = True
    user.save(update_fields=["is_subscription_active"])

    return subscription

class CreatePaymentOrderAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not is_razorpay_configured():
            return Response(
                {
                    "success": False,
                    "message": (
                        "Payments are not configured yet. Add valid Razorpay "
                        "keys in backend/.env before creating live orders."
                    ),
                    "code": "PAYMENTS_NOT_CONFIGURED",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        serializer = CreatePaymentOrderSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Payment order creation failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        plan = serializer.plan

        receipt = f"tezwave_{user.id}_{uuid.uuid4().hex[:18]}"

        try:
            razorpay_order = create_razorpay_order(
                amount=plan.price,
                currency=getattr(settings, "RAZORPAY_CURRENCY", "INR"),
                receipt=receipt,
                notes={
                    "user_id": str(user.id),
                    "user_email": user.email,
                    "plan_id": str(plan.id),
                    "plan_name": plan.name,
                    "plan_type": plan.plan_type,
                },
            )

            payment = PaymentTransaction.objects.create(
                user=user,
                plan=plan,
                amount=plan.price,
                currency=razorpay_order.get("currency", "INR"),
                razorpay_order_id=razorpay_order.get("id"),
                receipt=receipt,
                status=PaymentTransaction.STATUS_CREATED,
                raw_order_response=razorpay_order,
            )

            return Response(
                {
                    "success": True,
                    "message": "Payment order created successfully.",
                    "data": {
                        "payment_transaction_id": payment.id,
                        "razorpay_key_id": getattr(settings, "RAZORPAY_KEY_ID", ""),
                        "razorpay_order_id": payment.razorpay_order_id,
                        "amount": str(payment.amount),
                        "amount_in_paise": razorpay_order.get("amount"),
                        "currency": payment.currency,
                        "plan": {
                            "id": plan.id,
                            "name": plan.name,
                            "plan_type": plan.plan_type,
                            "price": str(plan.price),
                        },
                        "prefill": {
                            "name": user.full_name or user.username or "",
                            "email": user.email,
                            "contact": user.phone_number or "",
                        },
                    },
                },
                status=status.HTTP_201_CREATED,
            )

        except Exception as exc:
            return Response(
                {
                    "success": False,
                    "message": "Payment order creation failed.",
                    "error": str(exc),
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class PaymentConfigAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        configured = is_razorpay_configured()

        return Response(
            {
                "success": True,
                "message": "Payment configuration fetched successfully.",
                "data": {
                    "provider": "razorpay",
                    "configured": configured,
                    "currency": getattr(settings, "RAZORPAY_CURRENCY", "INR"),
                    "key_id": (
                        getattr(settings, "RAZORPAY_KEY_ID", "")
                        if configured
                        else ""
                    ),
                },
            },
            status=status.HTTP_200_OK,
        )


class VerifyPaymentAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not is_razorpay_configured():
            return Response(
                {
                    "success": False,
                    "message": "Payments are not configured yet.",
                    "code": "PAYMENTS_NOT_CONFIGURED",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        serializer = VerifyPaymentSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Payment verification failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        razorpay_order_id = serializer.validated_data["razorpay_order_id"]
        razorpay_payment_id = serializer.validated_data["razorpay_payment_id"]
        razorpay_signature = serializer.validated_data["razorpay_signature"]

        payment = (
            PaymentTransaction.objects.filter(
                user=user,
                razorpay_order_id=razorpay_order_id,
            )
            .select_related("plan")
            .first()
        )

        if not payment:
            return Response(
                {
                    "success": False,
                    "message": "Payment transaction not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if payment.status == PaymentTransaction.STATUS_VERIFIED:
            subscription = (
                UserSubscription.objects.filter(user=user)
                .select_related("plan")
                .first()
            )

            return Response(
                {
                    "success": True,
                    "message": "Payment already verified.",
                    "data": {
                        "payment_status": payment.status,
                        "subscription": (
                            UserSubscriptionSerializer(subscription).data
                            if subscription
                            else None
                        ),
                    },
                },
                status=status.HTTP_200_OK,
            )

        is_valid_signature = verify_razorpay_signature(
            order_id=razorpay_order_id,
            payment_id=razorpay_payment_id,
            signature=razorpay_signature,
        )

        if not is_valid_signature:
            payment.razorpay_payment_id = razorpay_payment_id
            payment.razorpay_signature = razorpay_signature
            payment.status = PaymentTransaction.STATUS_FAILED
            payment.failure_reason = "Invalid Razorpay payment signature."
            payment.raw_payment_response = request.data
            payment.save(
                update_fields=[
                    "razorpay_payment_id",
                    "razorpay_signature",
                    "status",
                    "failure_reason",
                    "raw_payment_response",
                    "updated_at",
                ]
            )

            return Response(
                {
                    "success": False,
                    "message": "Invalid payment signature.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            payment.razorpay_payment_id = razorpay_payment_id
            payment.razorpay_signature = razorpay_signature
            payment.status = PaymentTransaction.STATUS_VERIFIED
            payment.verified_at = timezone.now()
            payment.raw_payment_response = request.data
            payment.failure_reason = None
            payment.save(
                update_fields=[
                    "razorpay_payment_id",
                    "razorpay_signature",
                    "status",
                    "verified_at",
                    "raw_payment_response",
                    "failure_reason",
                    "updated_at",
                ]
            )

            # For now every paid subscription is valid for 30 days.
            # start_date = timezone.now()
            # end_date = start_date + timedelta(days=30)

            # subscription, _ = UserSubscription.objects.update_or_create(
            #     user=user,
            #     defaults={
            #         "plan": payment.plan,
            #         "status": UserSubscription.STATUS_ACTIVE,
            #         "start_date": start_date,
            #         "end_date": end_date,
            #         "auto_renew": False,
            #     },
            # )

            # user.is_subscription_active = True
            # user.save(update_fields=["is_subscription_active"])
            subscription = activate_user_subscription_from_payment(user, payment)
        subscription = (
            UserSubscription.objects.filter(user=user)
            .select_related("plan")
            .first()
        )

        return Response(
            {
                "success": True,
                "message": "Payment verified and subscription upgraded successfully.",
                "data": {
                    "payment_status": payment.status,
                    "razorpay_payment_id": payment.razorpay_payment_id,
                    "subscription": UserSubscriptionSerializer(subscription).data,
                },
            },
            status=status.HTTP_200_OK,
        )
    

class SyncPaymentAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not is_razorpay_configured():
            return Response(
                {
                    "success": False,
                    "message": "Payments are not configured yet.",
                    "code": "PAYMENTS_NOT_CONFIGURED",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        serializer = SyncPaymentSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Payment sync failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        razorpay_order_id = serializer.validated_data["razorpay_order_id"]

        payment = (
            PaymentTransaction.objects.filter(
                user=user,
                razorpay_order_id=razorpay_order_id,
            )
            .select_related("plan")
            .first()
        )

        if not payment:
            return Response(
                {
                    "success": False,
                    "message": "Payment transaction not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if payment.status == PaymentTransaction.STATUS_VERIFIED:
            subscription = (
                UserSubscription.objects.filter(user=user)
                .select_related("plan")
                .first()
            )

            return Response(
                {
                    "success": True,
                    "message": "Payment already verified.",
                    "data": {
                        "payment_status": payment.status,
                        "subscription": (
                            UserSubscriptionSerializer(subscription).data
                            if subscription
                            else None
                        ),
                    },
                },
                status=status.HTTP_200_OK,
            )

        try:
            razorpay_payments = fetch_razorpay_order_payments(razorpay_order_id)
            items = razorpay_payments.get("items", [])

            print("PAYMENT_SYNC_DEBUG: order_id =", razorpay_order_id)
            print("PAYMENT_SYNC_DEBUG: payments_count =", len(items))
            print("PAYMENT_SYNC_DEBUG: payments =", items)

            valid_payment = None

            for item in items:
                if item.get("status") in ["authorized", "captured"]:
                    valid_payment = item
                    break

            if not valid_payment:
                payment.raw_payment_response = razorpay_payments
                payment.failure_reason = "No authorized or captured payment found for this order."
                payment.save(
                    update_fields=[
                        "raw_payment_response",
                        "failure_reason",
                        "updated_at",
                    ]
                )

                return Response(
                    {
                        "success": False,
                        "message": "No successful payment found for this order yet.",
                        "data": {
                            "razorpay_order_id": razorpay_order_id,
                            "razorpay_payments": razorpay_payments,
                        },
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            with transaction.atomic():
                payment.razorpay_payment_id = valid_payment.get("id")
                payment.status = PaymentTransaction.STATUS_VERIFIED
                payment.verified_at = timezone.now()
                payment.raw_payment_response = valid_payment
                payment.failure_reason = None
                payment.save(
                    update_fields=[
                        "razorpay_payment_id",
                        "status",
                        "verified_at",
                        "raw_payment_response",
                        "failure_reason",
                        "updated_at",
                    ]
                )

                subscription = activate_user_subscription_from_payment(user, payment)

            return Response(
                {
                    "success": True,
                    "message": "Payment synced and subscription upgraded successfully.",
                    "data": {
                        "payment_status": payment.status,
                        "razorpay_payment_id": payment.razorpay_payment_id,
                        "subscription": UserSubscriptionSerializer(subscription).data,
                    },
                },
                status=status.HTTP_200_OK,
            )

        except Exception as exc:
            return Response(
                {
                    "success": False,
                    "message": "Payment sync failed.",
                    "error": str(exc),
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        

class PaymentHistoryAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        payments = (
            PaymentTransaction.objects.filter(user=request.user)
            .select_related("plan")
            .order_by("-created_at")
        )

        return Response(
            {
                "success": True,
                "message": "Payment history fetched successfully.",
                "data": {
                    "payments": PaymentTransactionSerializer(payments, many=True).data,
                },
            },
            status=status.HTTP_200_OK,
        )
