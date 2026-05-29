import hmac
import hashlib
from decimal import Decimal

import razorpay
from django.conf import settings


PLACEHOLDER_VALUES = {
    "",
    "replace-with-live-key-id",
    "replace-with-live-key-secret",
    "replace-with-live-webhook-secret",
}


def is_razorpay_configured():
    key_id = getattr(settings, "RAZORPAY_KEY_ID", "")
    key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", "")

    return (
        bool(key_id)
        and bool(key_secret)
        and key_id not in PLACEHOLDER_VALUES
        and key_secret not in PLACEHOLDER_VALUES
        and key_id.startswith(("rzp_test_", "rzp_live_"))
    )


def get_razorpay_client():
    if not is_razorpay_configured():
        raise ValueError(
            "Razorpay is not configured. Set valid RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET."
        )

    return razorpay.Client(
        auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
    )


def rupees_to_paise(amount):
    paise = int(Decimal(amount) * 100)

    if paise <= 0:
        raise ValueError("Payment amount must be greater than zero.")

    return paise


def create_razorpay_order(*, amount, currency, receipt, notes=None):
    client = get_razorpay_client()

    data = {
        "amount": rupees_to_paise(amount),
        "currency": currency,
        "receipt": receipt,
        "payment_capture": 1,
        "notes": notes or {},
    }

    return client.order.create(data=data)


def verify_razorpay_signature(*, order_id, payment_id, signature):
    secret = settings.RAZORPAY_KEY_SECRET.encode("utf-8")
    message = f"{order_id}|{payment_id}".encode("utf-8")

    generated_signature = hmac.new(
        secret,
        message,
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(generated_signature, signature)


def fetch_razorpay_order_payments(order_id):
    client = get_razorpay_client()
    return client.order.payments(order_id)
