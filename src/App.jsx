import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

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

function WorkspaceShell({ children }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Navbar />

      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <Sidebar />

        <main style={{ flex: 1, minWidth: 0, backgroundColor: "#f8fafc" }}>
          {children}
        </main>
      </div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route
          path="/"
          element={
            <WorkspaceShell>
              <DashboardLayout />
            </WorkspaceShell>
          }
        />
        <Route path="/dashboard" element={<Navigate to="/" replace />} />
        <Route
          path="/projects"
          element={
            <WorkspaceShell>
              <Projects />
            </WorkspaceShell>
          }
        />
        <Route
          path="/tasks"
          element={
            <WorkspaceShell>
              <Tasks />
            </WorkspaceShell>
          }
        />
        <Route
          path="/team"
          element={
            <WorkspaceShell>
              <Team />
            </WorkspaceShell>
          }
        />
        <Route
          path="/calendar"
          element={
            <WorkspaceShell>
              <Calendar />
            </WorkspaceShell>
          }
        />
        <Route
          path="/settings"
          element={
            <WorkspaceShell>
              <Settings />
            </WorkspaceShell>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;