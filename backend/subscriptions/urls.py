from django.urls import path

from .views import SubscriptionPlanListAPIView, MySubscriptionAPIView

urlpatterns = [
    path("plans/", SubscriptionPlanListAPIView.as_view(), name="subscription-plans"),
    path("my-subscription/", MySubscriptionAPIView.as_view(), name="my-subscription"),
]