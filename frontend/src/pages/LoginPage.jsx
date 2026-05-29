import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LockKeyhole, MessageSquareText, Mic2, ShieldCheck } from "lucide-react";

import { login } from "../api/authApi";
import { useAuth } from "../context/AuthContext";

function LoginPage() {
  const navigate = useNavigate();
  const { saveAuth } = useAuth();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await login(form);

      if (!data.success) {
        setError(data.message || "Login failed");
        return;
      }

      saveAuth({
        token: data.data.token,
        user: data.data.user,
      });

      navigate("/app");
    } catch (err) {
      setError(
        err?.response?.data?.errors?.non_field_errors?.[0] ||
          err?.response?.data?.message ||
          "Login failed"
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
            <ShieldCheck size={16} /> Secure AI interview workspace
          </span>
          <h1>Welcome back</h1>
          <p>
            Continue your interview coaching, usage tracking, voice sessions,
            and mini assistant workflow from one clean dashboard.
          </p>

          <div className="auth-feature-list">
            <span>
              <MessageSquareText size={18} /> Interview chat coach
            </span>
            <span>
              <Mic2 size={18} /> Voice practice suite
            </span>
            <span>
              <LockKeyhole size={18} /> Subscription protected
            </span>
          </div>
        </div>

        <form className="auth-card" onSubmit={handleSubmit}>
          <h2>Login</h2>
          <p>Enter your account details to continue.</p>

          {error && <div className="alert alert-error">{error}</div>}

          <label>Email</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            placeholder="you@example.com"
            required
          />

          <label>Password</label>
          <input
            type="password"
            value={form.password}
            onChange={(e) => updateField("password", e.target.value)}
            placeholder="Enter password"
            required
          />

          <button className="btn btn-primary full" disabled={loading}>
            {loading ? "Logging in..." : "Login"}
          </button>

          <div className="auth-footer">
            New here? <Link to="/signup">Create account</Link>
          </div>
        </form>
      </section>
    </main>
  );
}

export default LoginPage;
