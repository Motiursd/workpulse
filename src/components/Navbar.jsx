import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AIAssistantModal from "./AIAssistantModal";
import NotificationCenter from "./NotificationCenter";
import "../styles/navbar.css";

function Navbar() {
  const [aiOpen, setAiOpen] = useState(false);
  const { user, isAuthenticated, authLoading, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    showToast("You have been signed out.", "info");
    navigate("/login", { replace: true });
  };

  return (
    <>
      <header className="navbar">
        <Link
          to="/"
          style={{
            textDecoration: "none",
            color: "inherit",
          }}
        >
          <h2 style={{ margin: 0 }}>WorkPulse</h2>
        </Link>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          {isAuthenticated && <NotificationCenter />}

          <button
            type="button"
            onClick={() => setAiOpen(true)}
            style={{
              padding: "6px 12px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "#2563eb",
              color: "#ffffff",
              fontWeight: 600,
              fontSize: "13px",
              cursor: "pointer",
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
                  color: "#0f172a",
                  padding: "5px 10px",
                  borderRadius: "8px",
                  backgroundColor: "#f1f5f9",
                }}
              >
                {user.name || user.email || "Signed In"}
              </span>

              <button
                type="button"
                onClick={handleLogout}
                disabled={authLoading}
                style={{
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "1px solid #fecaca",
                  backgroundColor: "#fef2f2",
                  color: "#dc2626",
                  fontWeight: 600,
                  fontSize: "13px",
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
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  backgroundColor: "#ffffff",
                  color: "#0f172a",
                  fontWeight: 600,
                  fontSize: "13px",
                  textDecoration: "none",
                }}
              >
                Login
              </Link>

              <Link
                to="/register"
                style={{
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#0f172a",
                  color: "#ffffff",
                  fontWeight: 600,
                  fontSize: "13px",
                  textDecoration: "none",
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
