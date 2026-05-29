from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from .models import SubscriptionPlan, UserSubscription
from .serializers import SubscriptionPlanSerializer, UserSubscriptionSerializer


class SubscriptionPlanListAPIView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        plans = SubscriptionPlan.objects.filter(is_active=True).order_by(
            "sort_order",
            "price",
        )

        return Response(
            {
                "success": True,
                "message": "Subscription plans fetched successfully.",
                "data": {
                    "plans": SubscriptionPlanSerializer(plans, many=True).data,
                },
            },
            status=status.HTTP_200_OK,
        )


class MySubscriptionAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        subscription = (
            UserSubscription.objects.filter(user=request.user)
            .select_related("plan")
            .first()
        )

        if not subscription:
            return Response(
                {
                    "success": True,
                    "message": "No subscription found.",
                    "data": {
                        "subscription": None,
                    },
                },
                status=status.HTTP_200_OK,
            )

        return Response(
            {
                "success": True,
                "message": "Subscription fetched successfully.",
                "data": {
                    "subscription": UserSubscriptionSerializer(subscription).data,
                },
            },
            status=status.HTTP_200_OK,
        )