import React, { Component, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AppProvider } from "./context/AppContext";

import ProtectedRoute from "./components/ProtectedRoute";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import DashboardLayout from "./components/DashboardLayout";
import Projects from "./pages/Projects";
import Tasks from "./pages/Tasks";
import Team from "./pages/Team";
import Calendar from "./pages/Calendar";
import Settings from "./pages/Settings";
import Login from "./pages/Login";
import Register from "./pages/Register";
import "./styles/global.css";

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage:
        error?.message || "Something went wrong while rendering this view.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            padding: "24px",
            margin: "16px",
            backgroundColor: "#ffffff",
            border: "1px solid #fecaca",
            borderRadius: "12px",
            color: "#991b1b",
          }}
        >
          <h2 style={{ margin: "0 0 8px", fontSize: "18px" }}>
            Display Error
          </h2>
          <p style={{ margin: "0 0 14px", fontSize: "14px", color: "#475569" }}>
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() =>
              this.setState({ hasError: false, errorMessage: "" })
            }
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "#2563eb",
              color: "#ffffff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function WorkspaceShell({ children }) {
  const [isCompactView, setIsCompactView] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 900 : false
  );

  useEffect(() => {
    const handleResize = () => {
      setIsCompactView(window.innerWidth <= 900);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div
      className="app-layout"
      style={{
        backgroundColor: "#f8fafc",
        width: "100%",
        maxWidth: "100%",
        overflowX: "clip",
      }}
    >
      <Navbar />

      <div
        className="main-layout"
        style={{
          display: "flex",
          flexDirection: isCompactView ? "column" : "row",
          alignItems: isCompactView ? "stretch" : "flex-start",
          minHeight: "calc(100vh - 70px)",
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
        }}
      >
        <Sidebar />

        <main
          className="main-content"
          style={{
            backgroundColor: "#f8fafc",
            width: "100%",
            maxWidth: "100%",
            minWidth: 0,
            flex: "1 1 auto",
          }}
        >
          <RouteErrorBoundary>{children}</RouteErrorBoundary>
        </main>
      </div>
    </div>
  );
}

function ProtectedWorkspace({ children }) {
  return (
    <ProtectedRoute>
      <WorkspaceShell>{children}</WorkspaceShell>
    </ProtectedRoute>
  );
}

function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <AppProvider>
            <BrowserRouter>
              <Routes>
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <Login />
                    </PublicOnlyRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <PublicOnlyRoute>
                      <Register />
                    </PublicOnlyRoute>
                  }
                />

                <Route
                  path="/"
                  element={
                    <ProtectedWorkspace>
                      <DashboardLayout />
                    </ProtectedWorkspace>
                  }
                />
                <Route path="/dashboard" element={<Navigate to="/" replace />} />
                <Route
                  path="/projects"
                  element={
                    <ProtectedWorkspace>
                      <Projects />
                    </ProtectedWorkspace>
                  }
                />
                <Route
                  path="/tasks"
                  element={
                    <ProtectedWorkspace>
                      <Tasks />
                    </ProtectedWorkspace>
                  }
                />
                <Route
                  path="/team"
                  element={
                    <ProtectedWorkspace>
                      <Team />
                    </ProtectedWorkspace>
                  }
                />
                <Route
                  path="/calendar"
                  element={
                    <ProtectedWorkspace>
                      <Calendar />
                    </ProtectedWorkspace>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedWorkspace>
                      <Settings />
                    </ProtectedWorkspace>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AppProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;