import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import "../styles/dashboard.css";

const API_BASE = import.meta.env.VITE_API_URL || "";

function matchesCurrentUser(item, user) {
  const email = String(user?.email || "").trim().toLowerCase();
  const name = String(user?.name || "").trim().toLowerCase();
  const itemEmail = String(item?.userEmail || item?.email || "")
    .trim()
    .toLowerCase();
  const itemAssignee = String(item?.assignee || item?.lead || "")
    .trim()
    .toLowerCase();

  if (email && itemEmail && itemEmail === email) return true;
  if (name && itemAssignee && itemAssignee === name) return true;
  return false;
}

const Dashboard = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const {
    projects: contextProjects,
    tasks: contextTasks,
    activityLogs,
    onlineUsers,
    onlineCount,
    onlineMembersCount,
    isAdmin,
    searchQuery,
    setSearchQuery,
  } = useApp();

  const handleLogoutClick = async () => {
    const email = String(user?.email || "").trim().toLowerCase();
    if (email) {
      try {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-email": email,
          },
          body: JSON.stringify({ email }),
        });
      } catch {
        // proceed with local logout even if request fails
      }
    }
    logout?.();
  };

  const visibleProjects = useMemo(() => {
    const all = Array.isArray(contextProjects) ? contextProjects : [];
    const roleScoped = isAdmin
      ? all
      : all.filter((p) => matchesCurrentUser(p, user));

    const q = String(searchQuery || "").trim().toLowerCase();
    if (!q) return roleScoped;

    return roleScoped.filter((p) =>
      String(p?.name || p?.title || "").toLowerCase().includes(q)
    );
  }, [contextProjects, isAdmin, user, searchQuery]);

  const visibleTasks = useMemo(() => {
    const all = Array.isArray(contextTasks) ? contextTasks : [];
    const roleScoped = isAdmin
      ? all
      : all.filter((t) => matchesCurrentUser(t, user));

    const q = String(searchQuery || "").trim().toLowerCase();
    if (!q) return roleScoped;

    return roleScoped.filter((t) =>
      String(t?.title || t?.name || "").toLowerCase().includes(q)
    );
  }, [contextTasks, isAdmin, user, searchQuery]);

  const visibleActivities = useMemo(() => {
    const logs = Array.isArray(activityLogs) ? activityLogs : [];
    if (isAdmin) return logs.slice(0, 8);
    return logs
      .filter((log) => matchesCurrentUser(log, user))
      .slice(0, 6);
  }, [activityLogs, isAdmin, user]);

  const stats = useMemo(() => {
    const totalProjectsCount = visibleProjects.length;
    const totalTasks = visibleTasks.length;
    const completedTasks = visibleTasks.filter((t) => {
      const st = String(t?.status || "").toLowerCase();
      return (
        st === "completed" ||
        st === "done" ||
        st === "shipped" ||
        Boolean(t?.completed)
      );
    }).length;
    const pendingTasks = Math.max(0, totalTasks - completedTasks);
    const completionPct =
      totalTasks > 0 ? ((completedTasks / totalTasks) * 100).toFixed(1) : "0.0";

    if (isAdmin) {
      return [
        {
          id: "projects",
          label: "Total Workspace Projects",
          value: totalProjectsCount,
          trend: "All team projects",
          color: "blue",
        },
        {
          id: "tasks",
          label: "Total Workspace Tasks",
          value: totalTasks,
          trend: `${completedTasks} completed`,
          color: "indigo",
        },
        {
          id: "pending",
          label: "Pending Tasks",
          value: pendingTasks,
          trend: `${completionPct}% completed`,
          color: "amber",
        },
        {
          id: "online-members",
          label: "Online Members",
          value: typeof onlineMembersCount === "number" ? onlineMembersCount : 0,
          trend: `${typeof onlineCount === "number" ? onlineCount : 0} total online now`,
          color: "green",
        },
      ];
    }

    return [
      {
        id: "my-projects",
        label: "My Assigned Projects",
        value: totalProjectsCount,
        trend: "Personal scope",
        color: "blue",
      },
      {
        id: "my-tasks",
        label: "My Assigned Tasks",
        value: totalTasks,
        trend: `${pendingTasks} pending`,
        color: "indigo",
      },
      {
        id: "my-completed",
        label: "My Completed Tasks",
        value: completedTasks,
        trend: `${completionPct}% done`,
        color: "green",
      },
      {
        id: "my-status",
        label: "My Presence Status",
        value: isAuthenticated ? "Online" : "Offline",
        trend: user?.email || "Member session",
        color: "amber",
      },
    ];
  }, [
    visibleProjects,
    visibleTasks,
    isAdmin,
    onlineMembersCount,
    onlineCount,
    isAuthenticated,
    user?.email,
  ]);

  const safeOnlineUsers = Array.isArray(onlineUsers) ? onlineUsers : [];

  return (
    <div className="dashboard-page dashboard">
      <div className="dashboard-header">
        <div className="dashboard-heading__text">
          <h1>{isAdmin ? "Admin Control Dashboard" : "My Member Workspace"}</h1>
          <p className="dashboard-subtitle">
            {isAuthenticated && user
              ? isAdmin
                ? `Signed in as Admin (${user.name || user.email}) — Full team & live presence overview`
                : `Signed in as Member (${user.name || user.email}) — Showing your assigned work only`
              : "Welcome to WorkPulse — sign in to manage your workspace"}
          </p>
        </div>

        <div className="dashboard-actions">
          <input
            type="text"
            placeholder={isAdmin ? "Search all projects..." : "Search my projects..."}
            value={searchQuery || ""}
            onChange={(e) => setSearchQuery?.(e.target.value)}
            style={{
              padding: "9px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              width: "100%",
              maxWidth: "240px",
              minWidth: 0,
              backgroundColor: "#ffffff",
            }}
          />

          {isAuthenticated && (
            <button
              type="button"
              onClick={handleLogoutClick}
              className="btn-secondary"
            >
              Logout
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="stats-grid">
        {stats.map((item) => (
          <div key={item.id} className={`stat-card stat-${item.color}`}>
            <span className="stat-label">{item.label}</span>
            <h2 className="stat-value">{item.value}</h2>
            <span className="stat-trend">{item.trend}</span>
          </div>
        ))}
      </div>

      {/* Admin gets full Online Users directory; Member gets personal session note */}
      {isAdmin ? (
        <div
          className="dashboard-card"
          style={{ marginTop: "16px", padding: "14px 18px" }}
        >
          <div
            style={{
              fontSize: "13px",
              fontWeight: 600,
              color: "#0f172a",
              marginBottom: "8px",
            }}
          >
            Currently Logged-in Users ({safeOnlineUsers.length})
          </div>
          {safeOnlineUsers.length === 0 ? (
            <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
              No active sessions detected right now.
            </p>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {safeOnlineUsers.map((ou) => (
                <span
                  key={ou.email}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "4px 10px",
                    borderRadius: "999px",
                    fontSize: "12px",
                    fontWeight: 500,
                    backgroundColor: "#f0fdf4",
                    color: "#15803d",
                    border: "1px solid #bbf7d0",
                  }}
                >
                  <span>●</span>
                  <span>{ou.name || ou.email}</span>
                  <span>({ou.role || "member"})</span>
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          className="dashboard-card"
          style={{ marginTop: "16px", padding: "14px 18px" }}
        >
          <div style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>
            Member View Mode
          </div>
          <p style={{ fontSize: "13px", color: "#475569", margin: "4px 0 0" }}>
            Team-wide online user lists and admin management controls are restricted to Admins. You see only items assigned to your account.
          </p>
        </div>
      )}

      {/* Projects & Activity Section */}
      <div
        className="dashboard-main-grid dashboard-content-grid"
        style={{ marginTop: "24px" }}
      >
        <div className="dashboard-card dashboard-panel">
          <div className="card-header panel-header">
            <h3>{isAdmin ? "All Workspace Projects" : "My Projects"}</h3>
            <Link to="/projects" className="view-all-link">
              View all
            </Link>
          </div>

          {visibleProjects.length === 0 ? (
            <p>
              {isAdmin
                ? "No matching projects found."
                : "No projects are assigned to your account yet."}
            </p>
          ) : (
            <div className="project-list">
              {visibleProjects.map((project, idx) => {
                const rawPct = Number(project?.progress ?? 0);
                const pct = Number.isNaN(rawPct)
                  ? 0
                  : Math.max(0, Math.min(100, rawPct));
                const isCompleted =
                  project?.status === "Completed" || pct === 100;

                return (
                  <div key={project?.id ?? idx} className="project-item">
                    <div className="project-info">
                      <h4>
                        {project?.name || project?.title || "Untitled Project"}
                      </h4>
                      <p>
                        {project?.category || "General"} • Lead:{" "}
                        <strong>{project?.assignee || project?.lead || "Unassigned"}</strong>
                        {project?.deadline ? ` • Due ${project.deadline}` : ""}
                      </p>
                    </div>

                    <div className="project-progress-box">
                      <div className="progress-meta">
                        <span
                          className={`status-badge ${
                            isCompleted ? "status-completed" : "status-progress"
                          }`}
                        >
                          {project?.status ||
                            (isCompleted ? "Completed" : "In Progress")}
                        </span>
                        <span className="progress-percent">{pct}%</span>
                      </div>
                      <div className="progress-bar-bg">
                        <div
                          className={`progress-bar-fill ${
                            isCompleted ? "fill-green" : "fill-blue"
                          }`}
                          style={{ width: `${pct}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="dashboard-card dashboard-panel">
          <div className="card-header panel-header">
            <h3>{isAdmin ? "Live Team Activity" : "My Recent Activity"}</h3>
          </div>
          {visibleActivities.length === 0 ? (
            <p>No recent activity recorded for this view.</p>
          ) : (
            <div className="activity-list">
              {visibleActivities.map((act) => (
                <div key={act.id} className="activity-item">
                  <span className="activity-dot" aria-hidden="true"></span>
                  <div className="activity-content">
                    <p>{act.message}</p>
                    <span>
                      {act.timestamp
                        ? new Date(act.timestamp).toLocaleTimeString()
                        : "Just now"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;