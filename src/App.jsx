import React, { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { AppProvider } from "./context/AppContext";

import ErrorBoundary from "./components/ErrorBoundary";
import ProtectedRoute from "./components/ProtectedRoute";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import DashboardLayout from "./components/DashboardLayout";
import LandingPage from "./pages/LandingPage";
import Projects from "./pages/Projects";
import Tasks from "./pages/Tasks";
import Team from "./pages/Team";
import Calendar from "./pages/Calendar";
import Settings from "./pages/Settings";
import AuditLogs from "./pages/AuditLogs";
import Login from "./pages/Login";
import Register from "./pages/Register";

function PublicOnlyRoute({ children }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/app" replace />;
  }
  return children;
}

function WorkspaceShell({ children }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="app-layout" style={{ display: "flex", flexDirection: "column" }}>
      <Navbar
        mobileNavOpen={mobileNavOpen}
        onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
      />

      <div className="main-layout" style={{ flex: 1, minHeight: 0 }}>
        <Sidebar
          mobileOpen={mobileNavOpen}
          onCloseMobileNav={() => setMobileNavOpen(false)}
        />

        <main className="main-content" id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}

function ProtectedWorkspace({ children, requiredPermission }) {
  return (
    <ProtectedRoute requiredPermission={requiredPermission} fallbackPath="/app">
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
            <ErrorBoundary>
              <BrowserRouter>
                <Routes>
                  {/* Public SaaS Landing Page */}
                  <Route path="/" element={<LandingPage />} />

                  {/* Auth Routes */}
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

                  {/* Protected Workspace Routes */}
                  <Route
                    path="/app"
                    element={
                      <ProtectedWorkspace>
                        <DashboardLayout />
                      </ProtectedWorkspace>
                    }
                  />
                  <Route
                    path="/app/projects"
                    element={
                      <ProtectedWorkspace>
                        <Projects />
                      </ProtectedWorkspace>
                    }
                  />
                  <Route
                    path="/app/tasks"
                    element={
                      <ProtectedWorkspace>
                        <Tasks />
                      </ProtectedWorkspace>
                    }
                  />
                  <Route
                    path="/app/team"
                    element={
                      <ProtectedWorkspace>
                        <Team />
                      </ProtectedWorkspace>
                    }
                  />
                  <Route
                    path="/app/calendar"
                    element={
                      <ProtectedWorkspace>
                        <Calendar />
                      </ProtectedWorkspace>
                    }
                  />
                  <Route
                    path="/app/settings"
                    element={
                      <ProtectedWorkspace>
                        <Settings />
                      </ProtectedWorkspace>
                    }
                  />
                  <Route
                    path="/app/audit-logs"
                    element={
                      <ProtectedWorkspace>
                        <AuditLogs />
                      </ProtectedWorkspace>
                    }
                  />

                  {/* Backward-compatible redirects */}
                  <Route path="/dashboard" element={<Navigate to="/app" replace />} />
                  <Route path="/projects" element={<Navigate to="/app/projects" replace />} />
                  <Route path="/tasks" element={<Navigate to="/app/tasks" replace />} />
                  <Route path="/team" element={<Navigate to="/app/team" replace />} />
                  <Route path="/calendar" element={<Navigate to="/app/calendar" replace />} />
                  <Route path="/settings" element={<Navigate to="/app/settings" replace />} />
                  <Route path="/audit-logs" element={<Navigate to="/app/audit-logs" replace />} />

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </ErrorBoundary>
          </AppProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
