import React from 'react';
import DashboardLayout from "./src/components/DashboardLayout";
import "./src/styles/global.css";

function App() {
  return (
    <DashboardLayout>
      <div style={{ padding: "20px" }}>
        <h1>WorkPulse Dashboard</h1>
        <p>Dashboard layout connected successfully.</p>
      </div>
    </DashboardLayout>
  );
}

export default App;
