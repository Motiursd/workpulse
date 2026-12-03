
import React from "react";
import "../styles/sidebar.css";

function Sidebar() {
  return (
    <aside className="sidebar">

      <h3>Workspace</h3>

      <nav>
        <a href="/">Dashboard</a>
        <a href="/projects">Projects</a>
        <a href="/tasks">My Tasks</a>
        <a href="/calendar">Calendar</a>
        <a href="/settings">Settings</a>
      </nav>

    </aside>
  );
}

export default Sidebar;
