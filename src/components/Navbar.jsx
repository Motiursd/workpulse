import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useTheme } from "../context/ThemeContext";
import AIAssistantModal from "./AIAssistantModal";
import NotificationCenter from "./NotificationCenter";
import "../styles/navbar.css";

function Navbar({ mobileNavOpen = false, onToggleMobileNav }) {
  const [aiOpen, setAiOpen] = useState(false);
  const { user, isAuthenticated, authLoading, logout } = useAuth();
  const { showToast } = useToast();
  const theme = useTheme();
  const navigate = useNavigate();

  const isDark =
    theme?.theme === "dark" ||
    theme?.isDark ||
    (typeof document !== "undefined" &&
      document.documentElement.classList.contains("dark"));

  const handleToggleTheme = () => {
    if (typeof theme?.toggleTheme === "function") {
      theme.toggleTheme();
      return;
    }
    if (typeof theme?.setTheme === "function") {
      theme.setTheme(isDark ? "light" : "dark");
    }
  };

  const handleLogout = async () => {
    await logout();
    showToast("You have been signed out.", "info");
    navigate("/login", { replace: true });
  };

  const actionBtnBase = {
    padding: "6px 12px",
    borderRadius: "var(--radius-md)",
    fontWeight: 600,
    fontSize: "13px",
    textDecoration: "none",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    cursor: "pointer",
  };

  return (
    <>
      <header className="navbar">
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {typeof onToggleMobileNav === "function" && (
            <button
              type="button"
              onClick={onToggleMobileNav}
              aria-expanded={mobileNavOpen}
              aria-label="Toggle navigation menu"
              style={{
                ...actionBtnBase,
                border: "1px solid var(--border-strong)",
                backgroundColor: "var(--bg-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {mobileNavOpen ? "✕" : "☰"}
            </button>
          )}

          <Link
            to="/"
            style={{
              textDecoration: "none",
              color: "inherit",
            }}
          >
            <h2 style={{ margin: 0 }}>WorkPulse</h2>
          </Link>
        </div>

        <div className="navbar-right">
          {isAuthenticated && <NotificationCenter />}

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label="Toggle dark or light theme"
            style={{
              ...actionBtnBase,
              border: "1px solid var(--border-strong)",
              backgroundColor: "var(--bg-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {isDark ? "Light" : "Dark"}
          </button>

          <button
            type="button"
            onClick={() => setAiOpen(true)}
            style={{
              ...actionBtnBase,
              border: "none",
              backgroundColor: "var(--brand-primary)",
              color: "#ffffff",
            }}
          >
            AI Assistant
          </button>

          {isAuthenticated && user ? (
            <>
              <span
                style={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  padding: "5px 10px",
                  borderRadius: "var(--radius-md)",
                  backgroundColor: "var(--bg-subtle)",
                }}
              >
                {user.name || user.email || "Signed In"}
              </span>

              <button
                type="button"
                onClick={handleLogout}
                disabled={authLoading}
                style={{
                  ...actionBtnBase,
                  border: "1px solid color-mix(in srgb, var(--danger) 40%, transparent)",
                  backgroundColor: "color-mix(in srgb, var(--danger) 10%, transparent)",
                  color: "var(--danger)",
                  cursor: authLoading ? "not-allowed" : "pointer",
                }}
              >
                {authLoading ? "Logging out..." : "Logout"}
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                style={{
                  ...actionBtnBase,
                  border: "1px solid var(--border-strong)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-primary)",
                }}
              >
                Login
              </Link>

              <Link
                to="/register"
                style={{
                  ...actionBtnBase,
                  border: "none",
                  backgroundColor: "var(--brand-primary)",
                  color: "#ffffff",
                }}
              >
                Register
              </Link>
            </>
          )}
        </div>
      </header>

      <AIAssistantModal
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        projectTitle="WorkPulse"
      />
    </>
  );
}

export default Navbar;
