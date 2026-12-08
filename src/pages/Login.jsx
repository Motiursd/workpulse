import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import "../styles/dashboard.css";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateLoginForm({ email, password }) {
  const fieldErrors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    fieldErrors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    fieldErrors.email = "Please enter a valid email address (e.g., name@example.com).";
  }

  if (!password) {
    fieldErrors.password = "Password is required.";
  } else if (password.length < 6) {
    fieldErrors.password = "Password must be at least 6 characters long.";
  }

  return fieldErrors;
}

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [touched, setTouched] = useState({ email: false, password: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = location.state?.from?.pathname || "/";

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTo]);

  const notifySuccess = (message) => {
    if (typeof toast?.success === "function") {
      toast.success(message);
    } else if (typeof toast?.showToast === "function") {
      toast.showToast(message, "success");
    } else if (typeof toast?.addToast === "function") {
      toast.addToast(message, "success");
    }
  };

  const handleFieldChange = (field, value) => {
    if (formError) setFormError("");

    if (field === "email") {
      setEmail(value);
      if (touched.email || errors.email) {
        const nextErrors = validateLoginForm({ email: value, password });
        setErrors((prev) => ({ ...prev, email: nextErrors.email || "" }));
      }
    }

    if (field === "password") {
      setPassword(value);
      if (touched.password || errors.password) {
        const nextErrors = validateLoginForm({ email, password: value });
        setErrors((prev) => ({ ...prev, password: nextErrors.password || "" }));
      }
    }
  };

  const handleFieldBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateLoginForm({ email, password });
    setErrors((prev) => ({ ...prev, [field]: nextErrors[field] || "" }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setTouched({ email: true, password: true });
    setFormError("");

    const validationErrors = validateLoginForm({ email, password });
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const result = await Promise.resolve(
        login({
          email: normalizedEmail,
          password,
          rememberMe,
        })
      );

      if (result && result.ok === false) {
        setFormError(result.error || "Invalid email or password.");
        setSubmitting(false);
        return;
      }

      notifySuccess("Signed in to WorkPulse.");
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setFormError(
        err?.message || "Unable to sign in right now. Please try again."
      );
      setSubmitting(false);
    }
  };

  const getInputStyle = (hasError) => ({
    padding: "10px 12px",
    borderRadius: "8px",
    border: `1px solid ${hasError ? "#ef4444" : "#cbd5e1"}`,
    fontSize: "14px",
    width: "100%",
    boxSizing: "border-box",
    outline: "none",
    backgroundColor: "#ffffff",
    color: "#0f172a",
  });

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        backgroundColor: "#f8fafc",
      }}
    >
      <div
        className="dashboard-card"
        style={{
          width: "100%",
          maxWidth: "420px",
          padding: "28px",
        }}
      >
        <div style={{ marginBottom: "20px" }}>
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
          <h1 style={{ fontSize: "24px", margin: 0, color: "#0f172a" }}>
            Sign in
          </h1>
          <p className="dashboard-subtitle" style={{ marginTop: "6px" }}>
            Access your projects, tasks, team schedule, and settings.
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid #fecaca",
              backgroundColor: "#fef2f2",
              color: "#b91c1c",
              fontSize: "13px",
              marginBottom: "16px",
            }}
          >
            {formError}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          style={{ display: "flex", flexDirection: "column", gap: "14px" }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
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
              autoComplete="email"
              placeholder="motiur@workpulse.dev"
              value={email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              onChange={(e) => handleFieldChange("email", e.target.value)}
              onBlur={() => handleFieldBlur("email")}
              style={getInputStyle(Boolean(errors.email))}
            />
            {errors.email && (
              <span
                id="login-email-error"
                role="alert"
                style={{ fontSize: "12px", color: "#dc2626" }}
              >
                {errors.email}
              </span>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="login-password"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Password
            </label>
            <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "login-password-error" : undefined
                }
                onChange={(e) => handleFieldChange("password", e.target.value)}
                onBlur={() => handleFieldBlur("password")}
                style={{
                  ...getInputStyle(Boolean(errors.password)),
                  paddingRight: "64px",
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                style={{
                  position: "absolute",
                  right: "10px",
                  background: "transparent",
                  border: "none",
                  color: "#475569",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  padding: "4px 6px",
                }}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {errors.password && (
              <span
                id="login-password-error"
                role="alert"
                style={{ fontSize: "12px", color: "#dc2626" }}
              >
                {errors.password}
              </span>
            )}
          </div>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "13px",
              color: "#475569",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            Keep me signed in on this device
          </label>

          <button
            type="submit"
            className="btn-primary"
            disabled={submitting}
            style={{ width: "100%", padding: "10px 14px", marginTop: "4px" }}
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div
          style={{
            marginTop: "20px",
            paddingTop: "16px",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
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
        </div>
      </div>
    </div>
  );
};

export default Login;