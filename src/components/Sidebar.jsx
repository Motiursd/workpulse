import React from "react";
import { NavLink } from "react-router-dom";
import "../styles/sidebar.css";

const MENU_ITEMS = [
  { name: "Dashboard", path: "/app", end: true },
  { name: "Projects", path: "/app/projects" },
  { name: "My Tasks", path: "/app/tasks" },
  { name: "Team", path: "/app/team" },
  { name: "Calendar", path: "/app/calendar" },
  { name: "Settings", path: "/app/settings" },
  { name: "Audit Logs", path: "/app/audit-logs" },
];

function Sidebar({ mobileOpen = false, onCloseMobileNav }) {
  const handleLinkClick = () => {
    if (typeof onCloseMobileNav === "function") {
      onCloseMobileNav();
    }
  };

  return (
    <aside
      className={`sidebar ${mobileOpen ? "is-open" : ""}`}
      aria-label="Workspace navigation"
      data-mobile-open={mobileOpen ? "true" : "false"}
    >
      <h3>Workspace</h3>

      <nav aria-label="Primary sidebar links">
        {MENU_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.end}
            onClick={handleLinkClick}
            className={({ isActive }) =>
              isActive ? "sidebar-link active" : "sidebar-link"
            }
          >
            {item.name}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;
