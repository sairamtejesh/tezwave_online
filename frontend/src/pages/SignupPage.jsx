import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BadgeCheck, MailCheck, ShieldCheck, Sparkles } from "lucide-react";

import { sendOtp, verifyOtp, signup } from "../api/authApi";
import { useAuth } from "../context/AuthContext";

function SignupPage() {
  const navigate = useNavigate();
  const { saveAuth } = useAuth();

  const [step, setStep] = useState("form");
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone_number: "",
    password: "",
    otp_code: "",
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSendOtp = async () => {
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const data = await sendOtp({
        identifier: form.email,
        otp_type: "email",
      });

      if (data.success) {
        setStep("otp");
        setMessage("OTP sent. Please check your email.");
      } else {
        setError(data.message || "OTP send failed");
      }
    } catch (err) {
      setError(err?.response?.data?.message || "OTP send failed");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndSignup = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      const otpData = await verifyOtp({
        identifier: form.email,
        otp_type: "email",
        otp_code: form.otp_code,
      });

      if (!otpData.success) {
        setError(otpData.message || "OTP verification failed");
        return;
      }

      const signupData = await signup({
        email: form.email,
        full_name: form.full_name,
        phone_number: form.phone_number,
        password: form.password,
      });

      if (!signupData.success) {
        setError(signupData.message || "Signup failed");
        return;
      }

      saveAuth({
        token: signupData.data.token,
        user: signupData.data.user,
      });

      navigate("/app");
    } catch (err) {
      setError(
        err?.response?.data?.errors?.email?.[0] ||
          err?.response?.data?.message ||
          "Signup failed"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-shell">
        <div className="auth-hero-panel">
          <Link to="/" className="brand auth-brand">
            TEZWAVE
          </Link>
          <span className="auth-kicker">
            <Sparkles size={16} /> Premium AI preparation suite
          </span>
          <h1>Create your workspace</h1>
          <p>
            Sign up with OTP verification, start your 10-question voice trial,
            and upgrade when you are ready for the full TEZWAVE suite.
          </p>

          <div className="auth-feature-list">
            <span>
              <MailCheck size={18} /> Email OTP verification
            </span>
            <span>
              <BadgeCheck size={18} /> Trial usage visibility
            </span>
            <span>
              <ShieldCheck size={18} /> Pro access controls
            </span>
          </div>
        </div>

        <form className="auth-card" onSubmit={handleVerifyAndSignup}>
          <h2>Create account</h2>
          <p>Start practicing with secure email OTP verification.</p>

          {message && <div className="alert alert-success">{message}</div>}
          {error && <div className="alert alert-error">{error}</div>}

          <label>Full name</label>
          <input
            value={form.full_name}
            onChange={(e) => updateField("full_name", e.target.value)}
            placeholder="Your name"
            required
            disabled={step === "otp"}
          />

          <label>Email</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            placeholder="you@example.com"
            required
            disabled={step === "otp"}
          />

          <label>Phone number</label>
          <input
            value={form.phone_number}
            onChange={(e) => updateField("phone_number", e.target.value)}
            placeholder="Optional"
            disabled={step === "otp"}
          />

          <label>Password</label>
          <input
            type="password"
            value={form.password}
            onChange={(e) => updateField("password", e.target.value)}
            placeholder="Minimum 6 characters"
            required
            disabled={step === "otp"}
          />

          {step === "form" ? (
            <button
              type="button"
              className="btn btn-primary full"
              disabled={loading}
              onClick={handleSendOtp}
            >
              {loading ? "Sending OTP..." : "Send OTP"}
            </button>
          ) : (
            <>
              <label>OTP</label>
              <input
                value={form.otp_code}
                onChange={(e) => updateField("otp_code", e.target.value)}
                placeholder="123456"
                required
              />

              <button className="btn btn-primary full" disabled={loading}>
                {loading ? "Creating account..." : "Verify and Create Account"}
              </button>
            </>
          )}

          <div className="auth-footer">
            Already have account? <Link to="/login">Login</Link>
          </div>
        </form>
      </section>
    </main>
  );
}

export default SignupPage;
