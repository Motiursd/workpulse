import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../styles/dashboard.css";

const AUTH_SESSION_KEY = "workpulse_auth_session_v1";
const REGISTERED_USERS_KEY = "workpulse_registered_users_v1";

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

const Register = () => {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Frontend Developer");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setError("Please enter your full name.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const existingUsers = loadRegisteredUsers();
      const duplicate = existingUsers.some(
        (u) => String(u.email || "").toLowerCase() === cleanEmail
      );

      if (duplicate) {
        setError("An account with this email already exists. Please sign in.");
        setSubmitting(false);
        return;
      }

      const newUser = {
        id: Date.now(),
        name: cleanName,
        email: cleanEmail,
        role,
        password,
        createdAt: new Date().toISOString(),
      };

      localStorage.setItem(
        REGISTERED_USERS_KEY,
        JSON.stringify([newUser, ...existingUsers])
      );

      localStorage.setItem(
        AUTH_SESSION_KEY,
        JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          role,
          rememberMe: true,
          loggedInAt: new Date().toISOString(),
        })
      );

      navigate("/", { replace: true });
    } catch {
      setError("Unable to create account right now. Please try again.");
      setSubmitting(false);
    }
  };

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
          maxWidth: "440px",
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
            Create account
          </h1>
          <p className="dashboard-subtitle" style={{ marginTop: "6px" }}>
            Join your team workspace to manage projects and tasks.
          </p>
        </div>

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
              marginBottom: "16px",
            }}
          >
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "14px" }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="register-name"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Full Name
            </label>
            <input
              id="register-name"
              type="text"
              required
              autoComplete="name"
              placeholder="Motiur Rahman"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="register-email"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Email Address
            </label>
            <input
              id="register-email"
              type="email"
              required
              autoComplete="email"
              placeholder="motiur@workpulse.dev"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="register-role"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Role
            </label>
            <select
              id="register-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
                backgroundColor: "#ffffff",
              }}
            >
              <option value="Frontend Developer">Frontend Developer</option>
              <option value="Backend Developer">Backend Developer</option>
              <option value="UI/UX Designer">UI/UX Designer</option>
              <option value="QA Engineer">QA Engineer</option>
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="register-password"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Password
            </label>
            <input
              id="register-password"
              type="password"
              required
              autoComplete="new-password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="register-confirm"
              style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}
            >
              Confirm Password
            </label>
            <input
              id="register-confirm"
              type="password"
              required
              autoComplete="new-password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              style={{
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
              }}
            />
          </div>

          <button
            type="submit"
            className="btn-primary"
            disabled={submitting}
            style={{ width: "100%", padding: "10px 14px", marginTop: "4px" }}
          >
            {submitting ? "Creating account..." : "Create Account"}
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
          <span>Already have an account?</span>
          <Link
            to="/login"
            style={{ fontWeight: 600, color: "#2563eb", textDecoration: "none" }}
          >
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Register;