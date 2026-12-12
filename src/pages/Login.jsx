import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authService } from "../services/authService";
import GoogleAuthButton from "../components/GoogleAuthButton";
import "../styles/dashboard.css";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateCredentials({ email, password }) {
  const fieldErrors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    fieldErrors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    fieldErrors.email =
      "Please enter a valid email address (e.g., name@example.com).";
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
  const auth = useAuth();
  const toast = useToast();

  const {
    loginWithGoogle,
    isAuthenticated,
    authLoading = false,
    authError = "",
    clearAuthError,
  } = auth || {};

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [touched, setTouched] = useState({ email: false, password: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpHint, setOtpHint] = useState("");

  const isBusy = Boolean(submitting || authLoading);
  const displayError = formError || authError;
  const redirectTo = location.state?.from?.pathname || "/";

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTo]);

  const notifySuccess = (message) => {
    if (typeof toast?.showToast === "function") {
      toast.showToast(message, "success");
    } else if (typeof toast?.success === "function") {
      toast.success(message);
    } else if (typeof toast?.addToast === "function") {
      toast.addToast(message, "success");
    }
  };

  const resetExternalErrors = () => {
    if (formError) setFormError("");
    if (authError && typeof clearAuthError === "function") {
      clearAuthError();
    }
  };

  const handleFieldChange = (field, value) => {
    resetExternalErrors();

    if (field === "email") {
      setEmail(value);
      if (touched.email || errors.email) {
        const nextErrors = validateCredentials({ email: value, password });
        setErrors((prev) => ({ ...prev, email: nextErrors.email || "" }));
      }
    }

    if (field === "password") {
      setPassword(value);
      if (touched.password || errors.password) {
        const nextErrors = validateCredentials({ email, password: value });
        setErrors((prev) => ({ ...prev, password: nextErrors.password || "" }));
      }
    }
  };

  const handleFieldBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateCredentials({ email, password });
    setErrors((prev) => ({ ...prev, [field]: nextErrors[field] || "" }));
  };

  const handleRequestSignInCode = async (e) => {
    e.preventDefault();
    if (isBusy) return;

    setTouched({ email: true, password: true });
    resetExternalErrors();

    const validationErrors = validateCredentials({ email, password });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await authService.requestSignInCode({
        email: normalizedEmail,
        password,
      });

      setOtpRequested(true);
      setOtpCode("");
      setOtpHint(
        res?.message ||
          `6-digit verification code sent to ${normalizedEmail}. Check your inbox or spam folder.`
      );
    } catch (err) {
      setFormError(
        err?.message ||
          "Could not reach server. Make sure the backend server is running."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCodeAndLogin = async (e) => {
    e.preventDefault();
    if (isBusy) return;
    resetExternalErrors();

    const normalizedEmail = email.trim().toLowerCase();
    const cleanCode = otpCode.replace(/\D/g, "").slice(0, 6);

    if (!/^\d{6}$/.test(cleanCode)) {
      setFormError("Please paste or enter the 6-digit code from your email.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await authService.verifySignInCode({
        email: normalizedEmail,
        password,
        code: cleanCode,
        rememberMe,
      });

      if (result && result.ok === false) {
        setFormError(result.error || "Invalid 6-digit code.");
        setSubmitting(false);
        return;
      }

      const userName = result?.user?.name || normalizedEmail.split("@")[0];
      notifySuccess(`Welcome back, ${userName}!`);
      window.location.replace(redirectTo);
    } catch (err) {
      setFormError(err?.message || "Code verification failed.");
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = async (credential) => {
    if (isBusy || typeof loginWithGoogle !== "function") return;
    resetExternalErrors();
    setSubmitting(true);

    try {
      const result = await loginWithGoogle({ credential });
      if (result && result.ok === false) {
        setFormError(result.error || "Google sign-in failed.");
        setSubmitting(false);
        return;
      }

      const userName = result?.user?.name || result?.user?.email || "there";
      notifySuccess(`Signed in with Google as ${userName}!`);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setFormError(err?.message || "Unable to sign in with Google.");
      setSubmitting(false);
    }
  };

  const getInputStyle = (hasError) => ({
    padding: "10px 12px",
    borderRadius: "8px",
    border: `1px solid ${hasError ? "#ef4444" : "#cbd5e1"}`,
    fontSize: "14px",
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    outline: "none",
    backgroundColor: "#ffffff",
    color: "#0f172a",
  });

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
          <h1
            style={{
              fontSize: "clamp(20px, 5vw, 24px)",
              margin: 0,
              color: "#0f172a",
            }}
          >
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
          onSubmit={otpRequested ? handleVerifyCodeAndLogin : handleRequestSignInCode}
          style={{ display: "flex", flexDirection: "column", gap: "14px" }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              minWidth: 0,
            }}
          >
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
              disabled={otpRequested}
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

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              minWidth: 0,
            }}
          >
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
                aria-label={showPassword ? "Hide password" : "Show password"}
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
              autoComplete="current-password"
              placeholder="At least 6 characters"
              value={password}
              disabled={otpRequested}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "login-password-error" : undefined
              }
              onChange={(e) => handleFieldChange("password", e.target.value)}
              onBlur={() => handleFieldBlur("password")}
              style={getInputStyle(Boolean(errors.password))}
            />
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

          {otpRequested && (
            <div
              style={{
                padding: "12px",
                borderRadius: "10px",
                border: "1px solid #bfdbfe",
                backgroundColor: "#eff6ff",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#1d4ed8",
                }}
              >
                {otpHint}
              </div>
              <label
                htmlFor="login-otp-code"
                style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
              >
                6-Digit Verification Code
              </label>
              <input
                id="login-otp-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Paste 6-digit code from email"
                value={otpCode}
                onChange={(e) => {
                  resetExternalErrors();
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                }}
                style={{
                  ...getInputStyle(false),
                  letterSpacing: "0.2em",
                  fontWeight: 600,
                }}
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setOtpRequested(false);
                  setOtpCode("");
                  setOtpHint("");
                  resetExternalErrors();
                }}
                style={{
                  alignSelf: "flex-start",
                  background: "none",
                  border: "none",
                  padding: 0,
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#2563eb",
                  cursor: "pointer",
                }}
              >
                Change email or password
              </button>
            </div>
          )}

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

          {/* Box 1: Sign In */}
          <button
            type="submit"
            className="btn-primary"
            disabled={isBusy}
            style={{ width: "100%", padding: "11px 14px", marginTop: "4px" }}
          >
            {isBusy
              ? otpRequested
                ? "Verifying Code..."
                : "Sending 6-Digit Code..."
              : otpRequested
              ? "Verify Code & Sign In"
              : "Sign In"}
          </button>

          {/* Box 2: Sign in with Google */}
          <div style={{ width: "100%" }}>
            <GoogleAuthButton
              text="signin_with"
              disabled={isBusy}
              onCredential={handleGoogleCredential}
              onError={(msg) => setFormError(msg)}
            />
          </div>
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
            style={{
              fontWeight: 600,
              color: "#2563eb",
              textDecoration: "none",
            }}
          >
            Create an account
          </Link>
        </footer>
      </section>
    </main>
  );
};

export default Login;