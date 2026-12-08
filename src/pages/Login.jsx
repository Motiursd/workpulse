import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import "../styles/dashboard.css";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const Login = () => {
  const navigate = useNavigate();
  const { login, authLoading, authError, clearAuthError } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState("");

  const displayError = localError || authError;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (authLoading) return;

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setLocalError("Please enter a valid email address (e.g., name@example.com).");
      return;
    }

    if (!password || password.length < 6) {
      setLocalError("Password must be at least 6 characters long.");
      return;
    }

    setLocalError("");
    clearAuthError();

    try {
      const res = await login({ email: trimmedEmail, password, rememberMe });
      const userName = res?.user?.name || trimmedEmail.split("@")[0];
      showToast(`Welcome back, ${userName}!`, "info");
      navigate("/", { replace: true });
    } catch (err) {
      setLocalError(err.message || "Unable to sign in right now. Please try again.");
    }
  };

  return (
    <main
      style={{
        minHeight: "100dvh",
        width: "100%",
        boxSizing: "border-box",
        overflowX: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "clamp(14px, 4vw, 28px)",
        backgroundColor: "#f8fafc",
      }}
    >
      <section
        className="dashboard-card"
        aria-label="Sign in form"
        style={{
          width: "100%",
          maxWidth: "420px",
          minWidth: 0,
          boxSizing: "border-box",
          padding: "clamp(20px, 5vw, 28px)",
        }}
      >
        <header style={{ marginBottom: "20px" }}>
          <div
            style={{
              fontSize: "12px",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              color: "#2563eb",
              marginBottom: "6px",
            }}
          >
            WorkPulse Workspace
          </div>
          <h1 style={{ fontSize: "clamp(20px, 5vw, 24px)", margin: 0, color: "#0f172a" }}>
            Sign in
          </h1>
          <p className="dashboard-subtitle" style={{ marginTop: "6px" }}>
            Access your projects, tasks, team schedule, and settings.
          </p>
        </header>

        {displayError && (
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #fecaca",
              backgroundColor: "#fef2f2",
              color: "#b91c1c",
              fontSize: "13px",
              lineHeight: 1.45,
              marginBottom: "16px",
              overflowWrap: "anywhere",
            }}
          >
            {displayError}
          </div>
        )}

        <form
          noValidate
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "14px" }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
            <label
              htmlFor="login-email"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Email Address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="motiur@workpulse.dev"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (localError) setLocalError("");
                if (authError) clearAuthError();
              }}
              style={{
                width: "100%",
                minWidth: 0,
                boxSizing: "border-box",
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <label
                htmlFor="login-password"
                style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#2563eb",
                  cursor: "pointer",
                }}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (localError) setLocalError("");
                if (authError) clearAuthError();
              }}
              style={{
                width: "100%",
                minWidth: 0,
                boxSizing: "border-box",
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
              }}
            />
          </div>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "13px",
              color: "#475569",
              cursor: "pointer",
              lineHeight: 1.4,
            }}
          >
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span>Keep me signed in on this device</span>
          </label>

          <button
            type="submit"
            className="btn-primary"
            disabled={authLoading}
            style={{ width: "100%", padding: "11px 14px", marginTop: "4px" }}
          >
            {authLoading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <footer
          style={{
            marginTop: "20px",
            paddingTop: "16px",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "8px",
            fontSize: "13px",
            color: "#475569",
          }}
        >
          <span>New to WorkPulse?</span>
          <Link
            to="/register"
            style={{ fontWeight: 600, color: "#2563eb", textDecoration: "none" }}
          >
            Create an account
          </Link>
        </footer>
      </section>
    </main>
  );
};

export default Login;