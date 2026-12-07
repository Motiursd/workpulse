import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AIAssistantModal from "./AIAssistantModal";
import "../styles/navbar.css";

const AUTH_SESSION_KEY = "workpulse_auth_session_v1";

function readAuthSession() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function Navbar() {
  const [aiOpen, setAiOpen] = useState(false);
  const [session, setSession] = useState(readAuthSession);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setSession(readAuthSession());
  }, [location.pathname]);

  const handleLogout = () => {
    try {
      localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    setSession(null);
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

          {session ? (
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
                {session.name || session.email || "Signed In"}
              </span>

              <button
                type="button"
                onClick={handleLogout}
                style={{
                  padding: "6px 12px",
                  borderRadius: "8px",
                  border: "1px solid #fecaca",
                  backgroundColor: "#fef2f2",
                  color: "#dc2626",
                  fontWeight: 600,
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                Logout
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