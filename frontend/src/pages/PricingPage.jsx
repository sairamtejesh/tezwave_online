import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  LockKeyhole,
  MessageSquareText,
  Mic2,
  Sparkles,
  X,
  Zap,
} from "lucide-react";

import { getSubscriptionPlans, getMySubscription } from "../api/subscriptionApi";
import {
  getPaymentConfig,
  createPaymentOrder,
  verifyPayment,
} from "../api/paymentApi";
import { useAuth } from "../context/AuthContext";
import { loadRazorpayScript } from "../utils/loadRazorpay";

function PricingPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();

  const [plans, setPlans] = useState([]);
  const [mySubscription, setMySubscription] = useState(null);
  const [loadingPlanId, setLoadingPlanId] = useState(null);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [successPlan, setSuccessPlan] = useState(null);
  const [successSubscription, setSuccessSubscription] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    getSubscriptionPlans()
      .then((data) => {
        if (isMounted && data.success) {
          setPlans(data.data.plans);
        }
      })
      .catch((err) => {
        console.error("Plans load failed:", err);
        if (isMounted) {
          setError("Failed to load plans.");
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return undefined;

    let isMounted = true;

    getMySubscription()
      .then((data) => {
        if (isMounted && data.success) {
          setMySubscription(data.data.subscription);
        }
      })
      .catch((err) => {
        console.error("My subscription load failed:", err);
      });

    getPaymentConfig()
      .then((data) => {
        if (isMounted && data.success) {
          setPaymentConfig(data.data);
        }
      })
      .catch((err) => {
        console.error("Payment config load failed:", err);
      });

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  const handleChoosePlan = async (plan) => {
    setError("");
    setMessage("");
    setSuccessPlan(null);
    setSuccessSubscription(null);

    if (!isAuthenticated) {
      navigate("/signup");
      return;
    }

    if (plan.plan_type === "free" || Number(plan.price) <= 0) {
      setError("Free access is limited to the 10-question voice trial. Choose Pro or Premium to unlock the app.");
      return;
    }

    if (paymentConfig && !paymentConfig.configured) {
      setError(
        "Payments are not configured yet. Add valid Razorpay keys on the backend before accepting subscriptions."
      );
      return;
    }

    setLoadingPlanId(plan.id);

    try {
      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded) {
        setError("Razorpay checkout failed to load. Please try again.");
        return;
      }

      const orderData = await createPaymentOrder({
        plan_id: plan.id,
      });

      if (!orderData.success) {
        setError(orderData.message || "Payment order creation failed.");
        return;
      }

      const paymentData = orderData.data;
      localStorage.setItem(
        "crack_ai_latest_order_id",
        paymentData.razorpay_order_id
      );

      const options = {
        key: paymentData.razorpay_key_id,
        amount: paymentData.amount_in_paise,
        currency: paymentData.currency,
        name: "TEZWAVE",
        description: `${paymentData.plan.name} interview practice subscription`,
        order_id: paymentData.razorpay_order_id,

        prefill: {
          name: paymentData.prefill.name || user?.full_name || "",
          email: paymentData.prefill.email || user?.email || "",
          contact: paymentData.prefill.contact || user?.phone_number || "",
        },

        theme: {
          color: "#2563eb",
        },

        handler: async function (response) {
          try {
            setMessage("Payment completed. Verifying subscription...");

            const verifyData = await verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            if (!verifyData.success) {
              setError(
                verifyData.message ||
                  "Payment verification failed. Your payment may still be processing. Please refresh this page in a moment."
              );
              return;
            }

            setMySubscription(verifyData.data.subscription);
            setSuccessPlan(verifyData.data.subscription?.plan || plan);
            setSuccessSubscription(verifyData.data.subscription);
            setMessage("");
          } catch (err) {
            setError(
              err?.response?.data?.message ||
                "Payment verification failed. Your payment may still be processing. Please refresh this page in a moment."
            );
          }
        },

        modal: {
          ondismiss: function () {
            setMessage(
              "Payment popup closed. If you completed payment, your plan will update after verification."
            );
          },
        },
      };

      const razorpay = new window.Razorpay(options);

      razorpay.on("payment.failed", function (response) {
        console.error("Razorpay payment failed:", response.error);
        setError(response.error?.description || "Payment failed.");
      });

      razorpay.open();
    } catch (err) {
      const code = err?.response?.data?.code;
      setError(
        code === "PAYMENTS_NOT_CONFIGURED"
          ? "Payments are not configured yet. Add valid Razorpay keys on the backend before accepting subscriptions."
          : err?.response?.data?.message || "Payment failed."
      );
    } finally {
      setLoadingPlanId(null);
    }
  };

  const currentPlanType =
    mySubscription?.plan?.plan_type === "free"
      ? null
      : mySubscription?.plan?.plan_type;

  const planDetails = {
    free: {
      icon: LockKeyhole,
      badge: "Trial only",
      highlights: [
        "No free chat access",
        "10 lifetime voice questions",
        "Upgrade required for Mini",
      ],
    },
    pro: {
      icon: Zap,
      badge: "Best for daily practice",
      highlights: [
        "Unlock AI interview coach",
        "Voice assistant access",
        "Mini overlay assistant",
      ],
    },
    premium: {
      icon: Crown,
      badge: "Highest limits",
      highlights: [
        "Premium monthly usage",
        "Best for heavy preparation",
        "Priority-ready workspace",
      ],
    },
  };

  const activeSuccessDetails =
    planDetails[successPlan?.plan_type] || planDetails.pro;

  const handleCloseSuccess = () => {
    setSuccessPlan(null);
    setSuccessSubscription(null);
  };

  return (
    <main className="pricing-page">
      <nav className="nav">
        <Link to="/" className="brand">
          TEZWAVE
        </Link>

        <div className="nav-actions">
          {isAuthenticated ? (
            <Link to="/app" className="btn btn-secondary">
              Open App
            </Link>
          ) : (
            <>
              <Link to="/login">Login</Link>
              <Link to="/signup" className="btn btn-primary">
                Get Started
              </Link>
            </>
          )}
        </div>
      </nav>

      <section className="pricing-section">
        <div className="pricing-kicker">
          <Sparkles size={16} /> Professional plans for serious preparation
        </div>
        <h1>Choose the AI workspace that matches your ambition.</h1>
        <p>
          Free users only receive a 10-question voice trial. Upgrade to unlock
          chat coaching, the locked voice page, the mini assistant, and higher
          daily and monthly usage.
        </p>

        <div className="payment-trust-strip">
          <span><CheckCircle2 size={16} /> Secure Razorpay checkout</span>
          <span><Zap size={16} /> Instant plan activation</span>
          <span><Mic2 size={16} /> Voice + Mini on paid plans</span>
        </div>

        {message && <div className="pricing-alert success">{message}</div>}
        {error && <div className="pricing-alert error">{error}</div>}
        {isAuthenticated && paymentConfig && !paymentConfig.configured && (
          <div className="pricing-alert error">
            Payments are in setup mode. Configure `RAZORPAY_KEY_ID` and
            `RAZORPAY_KEY_SECRET` with valid `rzp_test_` or `rzp_live_` keys.
          </div>
        )}

        <div className="pricing-grid">
          {plans.map((plan) => {
            const isCurrentPlan = currentPlanType === plan.plan_type;
            const isLoading = loadingPlanId === plan.id;
            const details = planDetails[plan.plan_type] || planDetails.pro;
            const PlanIcon = details.icon;

            return (
              <div
                className={`pricing-card ${isCurrentPlan ? "active-plan" : ""}`}
                key={plan.id}
              >
                {isCurrentPlan ? (
                  <div className="current-badge">Current</div>
                ) : (
                  <div className="plan-ribbon">{details.badge}</div>
                )}

                <div className="plan-icon">
                  <PlanIcon size={24} />
                </div>

                <h2>{plan.name}</h2>
                <p>{plan.description}</p>

                <div className="price">
                  ₹{plan.price}
                  <span>/month</span>
                </div>

                <ul>
                  <li>{plan.daily_question_limit} questions / day</li>
                  <li>{plan.monthly_question_limit} questions / month</li>
                  {details.highlights.map((highlight) => (
                    <li key={highlight}>{highlight}</li>
                  ))}
                </ul>

                <button
                  className="btn btn-primary full"
                  disabled={isLoading || isCurrentPlan}
                  onClick={() => handleChoosePlan(plan)}
                >
                  {isCurrentPlan
                    ? "Current Plan"
                    : isLoading
                    ? "Opening Checkout..."
                    : plan.plan_type === "free"
                    ? "Start Free"
                    : `Upgrade to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {successPlan && (
        <div className="payment-success-overlay" role="dialog" aria-modal="true">
          <div className="payment-success-card">
            <button
              className="payment-success-close"
              onClick={handleCloseSuccess}
              aria-label="Close success message"
            >
              <X size={18} />
            </button>

            <div className="payment-success-icon">
              <CheckCircle2 size={34} />
            </div>

            <span className="payment-success-kicker">
              Payment successful
            </span>
            <h2>Congratulations, your {successPlan.name} plan is active.</h2>
            <p>
              You can now use your upgraded interview workspace without waiting.
              Start with voice practice, continue in chat, or keep the mini
              assistant ready beside your work.
            </p>

            <div className="payment-success-benefits">
              {activeSuccessDetails.highlights.map((highlight) => (
                <span key={highlight}>
                  <CheckCircle2 size={16} />
                  {highlight}
                </span>
              ))}
              {successSubscription?.end_date && (
                <span>
                  <Crown size={16} />
                  Active until {successSubscription.end_date}
                </span>
              )}
            </div>

            <div className="payment-success-actions">
              <button
                className="btn btn-primary"
                onClick={() => navigate("/voice")}
              >
                <Mic2 size={18} />
                Try Voice Assistant
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => navigate("/app")}
              >
                <MessageSquareText size={18} />
                Open Chat Coach
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => navigate("/mini")}
              >
                <ArrowRight size={18} />
                Launch Mini
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default PricingPage;
