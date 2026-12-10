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