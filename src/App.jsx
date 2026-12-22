import React from "react";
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
    return <Navigate to="/" replace />;
  }
  return children;
}

function WorkspaceShell({ children }) {
  return (
    <div
      className="app-layout"
      style={{ display: "flex", flexDirection: "column" }}
    >
      <Navbar />

      <div className="main-layout" style={{ flex: 1, minHeight: 0 }}>
        <Sidebar />

        <main
          className="main-content"
          style={{ backgroundColor: "#f8fafc" }}
        >
          {children}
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
              <ErrorBoundary>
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
                    path="/audit-logs"
                    element={
                      <ProtectedWorkspace>
                        <AuditLogs />
                      </ProtectedWorkspace>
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
                  <Route
                    path="/dashboard"
                    element={<Navigate to="/" replace />}
                  />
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
              </ErrorBoundary>
            </BrowserRouter>
          </AppProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
