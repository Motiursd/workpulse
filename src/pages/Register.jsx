import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import "../styles/dashboard.css";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
    isAuthenticated,
    authLoading = false,
    authError = "",
    clearAuthError,
  } = auth || {};

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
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

  const isBusy = Boolean(submitting || authLoading);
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

    const nextValues = getCurrentValues({ [field]: value });

    if (field === "fullName") setFullName(value);
    if (field === "email") setEmail(value);
    if (field === "role") setRole(value);
    if (field === "password") setPassword(value);
    if (field === "confirmPassword") setConfirmPassword(value);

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

  const strength = getPasswordStrength(password);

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
        aria-label="Create account form"
        style={{
          width: "100%",
          maxWidth: "440px",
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
            Create account
          </h1>
          <p className="dashboard-subtitle" style={{ marginTop: "6px" }}>
            Join your team workspace to manage projects and tasks.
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
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              minWidth: 0,
            }}
          >
            <label
              htmlFor="register-name"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Full Name
            </label>
            <input
              id="register-name"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Motiur Rahman"
              value={fullName}
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={
                errors.fullName ? "register-name-error" : undefined
              }
              onChange={(e) => handleFieldChange("fullName", e.target.value)}
              onBlur={() => handleFieldBlur("fullName")}
              style={getInputStyle(Boolean(errors.fullName))}
            />
            {errors.fullName && (
              <span
                id="register-name-error"
                role="alert"
                style={{ fontSize: "12px", color: "#dc2626" }}
              >
                {errors.fullName}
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
            <label
              htmlFor="register-email"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Email Address
            </label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="motiur@workpulse.dev"
              value={email}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={
                errors.email ? "register-email-error" : undefined
              }
              onChange={(e) => handleFieldChange("email", e.target.value)}
              onBlur={() => handleFieldBlur("email")}
              style={getInputStyle(Boolean(errors.email))}
            />
            {errors.email && (
              <span
                id="register-email-error"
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
            <label
              htmlFor="register-role"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Role
            </label>
            <select
              id="register-role"
              name="role"
              value={role}
              aria-invalid={Boolean(errors.role)}
              aria-describedby={errors.role ? "register-role-error" : undefined}
              onChange={(e) => handleFieldChange("role", e.target.value)}
              onBlur={() => handleFieldBlur("role")}
              style={getInputStyle(Boolean(errors.role))}
            >
              <option value="Frontend Developer">Frontend Developer</option>
              <option value="Backend Developer">Backend Developer</option>
              <option value="UI/UX Designer">UI/UX Designer</option>
              <option value="QA Engineer">QA Engineer</option>
            </select>
            {errors.role && (
              <span
                id="register-role-error"
                role="alert"
                style={{ fontSize: "12px", color: "#dc2626" }}
              >
                {errors.role}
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
            <label
              htmlFor="register-password"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Password
            </label>
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
              }}
            >
              <input
                id="register-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 6 characters"
                value={password}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "register-password-error" : undefined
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

            {password && (
              <div style={{ marginTop: "2px" }}>
                <div
                  style={{
                    height: "5px",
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
                      transition: "width 0.2s ease, background-color 0.2s ease",
                    }}
                  />
                </div>
                <div
                  style={{
                    fontSize: "11px",
                    color: strength.color,
                    fontWeight: 600,
                    marginTop: "4px",
                  }}
                >
                  Password strength: {strength.label}
                </div>
              </div>
            )}

            {errors.password && (
              <span
                id="register-password-error"
                role="alert"
                style={{ fontSize: "12px", color: "#dc2626" }}
              >
                {errors.password}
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
            <label
              htmlFor="register-confirm"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Confirm Password
            </label>
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
              }}
            >
              <input
                id="register-confirm"
                name="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter password"
                value={confirmPassword}
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={
                  errors.confirmPassword
                    ? "register-confirm-error"
                    : undefined
                }
                onChange={(e) =>
                  handleFieldChange("confirmPassword", e.target.value)
                }
                onBlur={() => handleFieldBlur("confirmPassword")}
                style={{
                  ...getInputStyle(Boolean(errors.confirmPassword)),
                  paddingRight: "64px",
                }}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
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
                {showConfirmPassword ? "Hide" : "Show"}
              </button>
            </div>
            {errors.confirmPassword && (
              <span
                id="register-confirm-error"
                role="alert"
                style={{ fontSize: "12px", color: "#dc2626" }}
              >
                {errors.confirmPassword}
              </span>
            )}
          </div>

          <button
            type="submit"
            className="btn-primary"
            disabled={isBusy}
            style={{ width: "100%", padding: "11px 14px", marginTop: "4px" }}
          >
            {isBusy ? "Creating account..." : "Create Account"}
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
          <span>Already have an account?</span>
          <Link
            to="/login"
            style={{
              fontWeight: 600,
              color: "#2563eb",
              textDecoration: "none",
            }}
          >
            Sign in
          </Link>
        </footer>
      </section>
    </main>
  );
};

export default Register;