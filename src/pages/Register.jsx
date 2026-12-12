import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { authService } from "../services/authService";
import GoogleAuthButton from "../components/GoogleAuthButton";
import "../styles/dashboard.css";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const ROLE_OPTIONS = [
  "Frontend Developer",
  "Backend Developer",
  "Full Stack Developer",
  "UI/UX Designer",
  "QA Engineer",
  "Project Manager",
];

function getPasswordStrength(password) {
  if (!password) {
    return { score: 0, label: "", color: "#e2e8f0", width: "0%" };
  }

  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return { score, label: "Weak", color: "#ef4444", width: "33%" };
  }
  if (score <= 3) {
    return { score, label: "Fair", color: "#f59e0b", width: "66%" };
  }
  return { score, label: "Strong", color: "#16a34a", width: "100%" };
}

function validateRegisterForm({
  fullName,
  email,
  role,
  password,
  confirmPassword,
}) {
  const fieldErrors = {};
  const cleanName = fullName.trim();
  const cleanEmail = email.trim();

  if (!cleanName) {
    fieldErrors.fullName = "Full name is required.";
  } else if (cleanName.length < 2) {
    fieldErrors.fullName = "Full name must be at least 2 characters.";
  }

  if (!cleanEmail) {
    fieldErrors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(cleanEmail)) {
    fieldErrors.email =
      "Please enter a valid email address (e.g., name@example.com).";
  }

  if (!role || !role.trim()) {
    fieldErrors.role = "Please select a role.";
  }

  if (!password) {
    fieldErrors.password = "Password is required.";
  } else if (password.length < 6) {
    fieldErrors.password = "Password must be at least 6 characters long.";
  }

  if (!confirmPassword) {
    fieldErrors.confirmPassword = "Please confirm your password.";
  } else if (password !== confirmPassword) {
    fieldErrors.confirmPassword = "Passwords do not match.";
  }

  return fieldErrors;
}

const Register = () => {
  const navigate = useNavigate();
  const auth = useAuth();
  const toast = useToast();

  const {
    register,
    loginWithGoogle,
    isAuthenticated,
    authLoading = false,
    authError = "",
    clearAuthError,
  } = auth || {};

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [otpInfo, setOtpInfo] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);

  const [role, setRole] = useState("Frontend Developer");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [touched, setTouched] = useState({
    fullName: false,
    email: false,
    role: false,
    password: false,
    confirmPassword: false,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isBusy = Boolean(submitting || authLoading || otpLoading);
  const displayError = formError || authError;

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const notifySuccess = (message) => {
    if (typeof toast?.showToast === "function") {
      toast.showToast(message, "success");
    } else if (typeof toast?.success === "function") {
      toast.success(message);
    } else if (typeof toast?.addToast === "function") {
      toast.addToast(message, "success");
    }
  };

  const getCurrentValues = (overrides = {}) => ({
    fullName,
    email,
    role,
    password,
    confirmPassword,
    ...overrides,
  });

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
      setEmailVerified(false);
      setOtpSent(false);
      setOtpCode("");
      setOtpInfo("");
    }
    if (field === "fullName") setFullName(value);
    if (field === "role") setRole(value);
    if (field === "password") setPassword(value);
    if (field === "confirmPassword") setConfirmPassword(value);

    const nextValues = getCurrentValues({ [field]: value });
    const nextValidation = validateRegisterForm(nextValues);

    setErrors((prev) => {
      const updated = { ...prev };
      if (touched[field] || prev[field]) {
        updated[field] = nextValidation[field] || "";
      }
      if (
        field === "password" &&
        (touched.confirmPassword || prev.confirmPassword)
      ) {
        updated.confirmPassword = nextValidation.confirmPassword || "";
      }
      return updated;
    });
  };

  const handleFieldBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextValidation = validateRegisterForm(getCurrentValues());
    setErrors((prev) => ({
      ...prev,
      [field]: nextValidation[field] || "",
    }));
  };

  const handleSendOtp = async () => {
    if (isBusy || typeof authService?.requestEmailVerificationCode !== "function") {
      return;
    }
    resetExternalErrors();
    setOtpInfo("");
    setTouched((prev) => ({ ...prev, email: true }));

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setErrors((prev) => ({
        ...prev,
        email: "Please enter a valid email address first.",
      }));
      return;
    }

    setOtpLoading(true);
    try {
      const res = await authService.requestEmailVerificationCode({
        email: cleanEmail,
        purpose: "register",
      });
      setOtpSent(true);
      setEmailVerified(false);
      setErrors((prev) => ({ ...prev, email: "" }));
      if (res?.previewCode) {
        setOtpInfo(
          `Code sent to ${cleanEmail} (Test code: ${res.previewCode})`
        );
      } else {
        setOtpInfo(`6-digit verification code sent to ${cleanEmail}.`);
      }
      notifySuccess("6-digit verification code sent.");
    } catch (err) {
      setFormError(err?.message || "Failed to send verification code.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (isBusy || typeof authService?.verifyEmailCode !== "function") {
      return;
    }
    resetExternalErrors();

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = otpCode.trim();

    if (!/^\d{6}$/.test(cleanCode)) {
      setFormError("Please enter a valid 6-digit code.");
      return;
    }

    setOtpLoading(true);
    try {
      await authService.verifyEmailCode({
        email: cleanEmail,
        code: cleanCode,
      });
      setEmailVerified(true);
      setErrors((prev) => ({ ...prev, email: "" }));
      setOtpInfo(`Verified: ${cleanEmail}`);
      notifySuccess("Email address verified!");
    } catch (err) {
      setEmailVerified(false);
      setFormError(err?.message || "Invalid or expired verification code.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isBusy) return;

    setTouched({
      fullName: true,
      email: true,
      role: true,
      password: true,
      confirmPassword: true,
    });
    resetExternalErrors();

    const validationErrors = validateRegisterForm(getCurrentValues());
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    if (typeof register !== "function") {
      setFormError("Registration service is unavailable right now.");
      return;
    }

    setSubmitting(true);

    try {
      const cleanName = fullName.trim();
      const cleanEmail = email.trim().toLowerCase();

      const result = await Promise.resolve(
        register({
          name: cleanName,
          fullName: cleanName,
          email: cleanEmail,
          role,
          password,
          emailVerified,
        })
      );

      if (result && result.ok === false) {
        setFormError(
          result.error ||
            "Unable to create account right now. Please try again."
        );
        setSubmitting(false);
        return;
      }

      notifySuccess("Account created successfully. Welcome to WorkPulse!");
      navigate("/", { replace: true });
    } catch (err) {
      setFormError(
        err?.message || "Unable to create account right now. Please try again."
      );
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = async (credential) => {
    if (isBusy || typeof loginWithGoogle !== "function") return;
    resetExternalErrors();
    setSubmitting(true);

    try {
      const result = await loginWithGoogle({ credential, role });
      if (result && result.ok === false) {
        setFormError(result.error || "Google sign-up failed.");
        setSubmitting(false);
        return;
      }
      notifySuccess("Welcome to WorkPulse! Signed in with Google.");
      navigate("/", { replace: true });
    } catch (err) {
      setFormError(err?.message || "Unable to sign up with Google.");
      setSubmitting(false);
    }
  };

  const strength = getPasswordStrength(password);

  const getInputStyle = (hasError) => ({
    width: "100%",
    minWidth: 0,
    padding: "10px 12px",
    borderRadius: "8px",
    border: hasError ? "1px solid #ef4444" : "1px solid #cbd5e1",
    backgroundColor: "#ffffff",
    color: "#0f172a",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box",
  });

  const labelStyle = {
    display: "block",
    marginBottom: "6px",
    fontSize: "14px",
    fontWeight: 600,
    color: "#1e293b",
  };

  const fieldErrorStyle = {
    marginTop: "4px",
    fontSize: "12px",
    color: "#dc2626",
    overflowWrap: "anywhere",
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        width: "100%",
        overflowX: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "clamp(14px, 4vw, 24px)",
        backgroundColor: "#f8fafc",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "440px",
          minWidth: 0,
          backgroundColor: "#ffffff",
          borderRadius: "12px",
          padding: "clamp(18px, 5vw, 28px)",
          boxShadow: "0 10px 25px rgba(15, 23, 42, 0.08)",
          border: "1px solid #e2e8f0",
          boxSizing: "border-box",
        }}
      >
        <div style={{ marginBottom: "20px", textAlign: "center" }}>
          <h1
            style={{
              margin: "0 0 6px",
              fontSize: "clamp(20px, 5vw, 24px)",
              color: "#0f172a",
            }}
          >
            Create WorkPulse Account
          </h1>
          <p style={{ margin: 0, fontSize: "14px", color: "#64748b" }}>
            Verify your email ownership or continue with Google.
          </p>
        </div>

        {displayError && (
          <div
            role="alert"
            style={{
              marginBottom: "16px",
              padding: "10px 12px",
              borderRadius: "8px",
              backgroundColor: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#b91c1c",
              fontSize: "13px",
              overflowWrap: "anywhere",
            }}
          >
            {displayError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div style={{ marginBottom: "14px", minWidth: 0 }}>
            <label htmlFor="fullName" style={labelStyle}>
              Full Name
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              value={fullName}
              onChange={(e) => handleFieldChange("fullName", e.target.value)}
              onBlur={() => handleFieldBlur("fullName")}
              placeholder="Enter your full name"
              disabled={isBusy}
              style={getInputStyle(Boolean(errors.fullName))}
            />
            {errors.fullName && (
              <p style={fieldErrorStyle}>{errors.fullName}</p>
            )}
          </div>

          <div style={{ marginBottom: "14px", minWidth: 0 }}>
            <label htmlFor="email" style={labelStyle}>
              Email Address
            </label>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "8px",
                alignItems: "center",
              }}
            >
              <input
                id="email"
                name="email"
                type="email"
                value={email}
                onChange={(e) => handleFieldChange("email", e.target.value)}
                onBlur={() => handleFieldBlur("email")}
                placeholder="name@example.com"
                disabled={isBusy || emailVerified}
                style={{
                  ...getInputStyle(Boolean(errors.email)),
                  flex: "1 1 180px",
                }}
              />
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={isBusy || emailVerified}
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: emailVerified ? "#dcfce7" : "#f1f5f9",
                  color: emailVerified ? "#15803d" : "#0f172a",
                  fontSize: "13px",
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  cursor: isBusy || emailVerified ? "default" : "pointer",
                }}
              >
                {emailVerified
                  ? "Verified"
                  : otpSent
                  ? "Resend Code"
                  : "Send Code"}
              </button>
            </div>

            {otpInfo && (
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: "12px",
                  color: emailVerified ? "#15803d" : "#2563eb",
                  fontWeight: 500,
                  overflowWrap: "anywhere",
                }}
              >
                {otpInfo}
              </p>
            )}

            {otpSent && !emailVerified && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginTop: "8px",
                  alignItems: "center",
                }}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="6-digit code"
                  disabled={isBusy}
                  style={{
                    ...getInputStyle(false),
                    flex: "1 1 150px",
                  }}
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={isBusy || otpCode.length !== 6}
                  style={{
                    padding: "10px 14px",
                    borderRadius: "8px",
                    border: "none",
                    backgroundColor:
                      otpCode.length === 6 && !isBusy ? "#0f172a" : "#94a3b8",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor:
                      otpCode.length === 6 && !isBusy
                        ? "pointer"
                        : "not-allowed",
                  }}
                >
                  Verify
                </button>
              </div>
            )}

            {errors.email && <p style={fieldErrorStyle}>{errors.email}</p>}
          </div>

          <div style={{ marginBottom: "14px", minWidth: 0 }}>
            <label htmlFor="role" style={labelStyle}>
              Role
            </label>
            <select
              id="role"
              name="role"
              value={role}
              onChange={(e) => handleFieldChange("role", e.target.value)}
              onBlur={() => handleFieldBlur("role")}
              disabled={isBusy}
              style={getInputStyle(Boolean(errors.role))}
            >
              {ROLE_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            {errors.role && <p style={fieldErrorStyle}>{errors.role}</p>}
          </div>

          <div style={{ marginBottom: "14px", minWidth: 0 }}>
            <label htmlFor="password" style={labelStyle}>
              Password
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => handleFieldChange("password", e.target.value)}
                onBlur={() => handleFieldBlur("password")}
                placeholder="At least 6 characters"
                disabled={isBusy}
                style={{
                  ...getInputStyle(Boolean(errors.password)),
                  paddingRight: "64px",
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={isBusy}
                style={{
                  position: "absolute",
                  right: "10px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  color: "#475569",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>

            {password && (
              <div style={{ marginTop: "8px" }}>
                <div
                  style={{
                    height: "6px",
                    width: "100%",
                    backgroundColor: "#e2e8f0",
                    borderRadius: "999px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: strength.width,
                      backgroundColor: strength.color,
                      transition: "width 0.2s ease",
                    }}
                  />
                </div>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: "12px",
                    color: strength.color,
                    fontWeight: 500,
                  }}
                >
                  Password strength: {strength.label}
                </p>
              </div>
            )}

            {errors.password && (
              <p style={fieldErrorStyle}>{errors.password}</p>
            )}
          </div>

          <div style={{ marginBottom: "20px", minWidth: 0 }}>
            <label htmlFor="confirmPassword" style={labelStyle}>
              Confirm Password
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) =>
                  handleFieldChange("confirmPassword", e.target.value)
                }
                onBlur={() => handleFieldBlur("confirmPassword")}
                placeholder="Re-enter your password"
                disabled={isBusy}
                style={{
                  ...getInputStyle(Boolean(errors.confirmPassword)),
                  paddingRight: "64px",
                }}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                disabled={isBusy}
                style={{
                  position: "absolute",
                  right: "10px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  color: "#475569",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {showConfirmPassword ? "Hide" : "Show"}
              </button>
            </div>
            {errors.confirmPassword && (
              <p style={fieldErrorStyle}>{errors.confirmPassword}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isBusy}
            style={{
              width: "100%",
              padding: "11px 16px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: isBusy ? "#94a3b8" : "#2563eb",
              color: "#ffffff",
              fontSize: "15px",
              fontWeight: 600,
              cursor: isBusy ? "not-allowed" : "pointer",
            }}
          >
            {isBusy ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            margin: "18px 0 14px",
            color: "#94a3b8",
            fontSize: "12px",
            fontWeight: 600,
          }}
        >
          <span style={{ flex: 1, height: "1px", backgroundColor: "#e2e8f0" }} />
          <span>OR</span>
          <span style={{ flex: 1, height: "1px", backgroundColor: "#e2e8f0" }} />
        </div>

        <GoogleAuthButton
          text="signup_with"
          disabled={isBusy}
          onCredential={handleGoogleCredential}
          onError={(msg) => setFormError(msg)}
        />

        <p
          style={{
            marginTop: "18px",
            marginBottom: 0,
            textAlign: "center",
            fontSize: "13px",
            color: "#64748b",
          }}
        >
          Already have an account?{" "}
          <Link
            to="/login"
            style={{ color: "#2563eb", fontWeight: 600, textDecoration: "none" }}
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Register;