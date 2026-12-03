import React from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";

import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import Dashboard from "./components/DashboardLayout";

function Placeholder({ title }) {
  return (
    <div style={{ padding: "30px" }}>
      <h1>{title}</h1>
      <p>Welcome to WorkPulse!</p>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Navbar />

      <div style={{ display: "flex" }}>
        <Sidebar />

        <main style={{ flex: 1, minWidth: 0 }}>
          <Routes>
            <Route path="/" element={<Dashboard />} />

            <Route
              path="/projects"
              element={<Placeholder title="Projects" />}
            />

            <Route
              path="/tasks"
              element={<Placeholder title="My Tasks" />}
            />

            <Route
              path="/team"
              element={<Placeholder title="Team" />}
            />

            <Route
              path="/login"
              element={<Placeholder title="Login" />}
            />

            <Route
              path="/register"
              element={<Placeholder title="Register" />}
            />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
