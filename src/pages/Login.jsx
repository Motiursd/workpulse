import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../styles/dashboard.css";

const AUTH_SESSION_KEY = "workpulse_auth_session_v1";
const REGISTERED_USERS_KEY = "workpulse_registered_users_v1";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function loadRegisteredUsers() {
  try {
    const raw = localStorage.getItem(REGISTERED_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatNameFromEmail(email) {
  const localPart = String(email || "").split("@")[0] || "WorkPulse Member";
  return (
    localPart
      .replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .trim() || "WorkPulse Member"
  );
}

const Login = () => {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address (e.g., name@example.com).");
      return;
    }

    if (!password || password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const users = loadRegisteredUsers();
      const matchedUser = users.find(
        (u) => String(u.email || "").trim().toLowerCase() === trimmedEmail
      );

      if (matchedUser && matchedUser.password && matchedUser.password !== password) {
        setError("Incorrect password for this account.");
        setSubmitting(false);
        return;
      }

      const displayName = matchedUser?.name || formatNameFromEmail(trimmedEmail);

      const session = {
        name: displayName,
        email: trimmedEmail,
        role: matchedUser?.role || "Frontend & Full-Stack Lead",
        rememberMe,
        loggedInAt: new Date().toISOString(),
      };

      localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
      navigate("/", { replace: true });
    } catch {
      setError("Unable to sign in right now. Please try again.");
      setSubmitting(false);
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

        {error && (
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
            {error}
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
                if (error) setError("");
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
                if (error) setError("");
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
            disabled={submitting}
            style={{ width: "100%", padding: "11px 14px", marginTop: "4px" }}
          >
            {submitting ? "Signing in..." : "Sign In"}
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