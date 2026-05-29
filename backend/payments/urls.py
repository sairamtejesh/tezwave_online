from django.urls import path

from .views import (
    PaymentConfigAPIView,
    CreatePaymentOrderAPIView,
    VerifyPaymentAPIView,
    SyncPaymentAPIView,
    PaymentHistoryAPIView,
)

urlpatterns = [
    path("config/", PaymentConfigAPIView.as_view(), name="payment-config"),
    path("create-order/", CreatePaymentOrderAPIView.as_view(), name="create-payment-order"),
    path("verify/", VerifyPaymentAPIView.as_view(), name="verify-payment"),
    path("sync/", SyncPaymentAPIView.as_view(), name="sync-payment"),
    path("history/", PaymentHistoryAPIView.as_view(), name="payment-history"),
]
