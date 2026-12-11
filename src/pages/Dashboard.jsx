import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import "../styles/dashboard.css";

const API_BASE = import.meta.env.VITE_API_URL || "";

const fallbackProjects = [
  {
    id: 1,
    name: "Website Development",
    category: "Web Development",
    status: "In Progress",
    progress: 75,
    deadline: "Dec 15, 2026",
    lead: "Motiur Rahman",
  },
  {
    id: 2,
    name: "Mobile App Design",
    category: "UI/UX Design",
    status: "In Progress",
    progress: 45,
    deadline: "Dec 22, 2026",
    lead: "Estiak Ahmed",
  },
  {
    id: 3,
    name: "Database Management",
    category: "Backend & DB",
    status: "Completed",
    progress: 100,
    deadline: "Dec 01, 2026",
    lead: "Motiur Rahman",
  },
];

const recentActivities = [
  { id: 1, user: "Motiur Rahman", action: "merged PR #1 into develop", time: "15 mins ago" },
  { id: 2, user: "Estiak Ahmed", action: "reviewed layout & sidebar updates", time: "1 hour ago" },
  { id: 3, user: "Motiur Rahman", action: "completed Database Management milestone", time: "Yesterday" },
];

const Dashboard = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const {
    projects: contextProjects,
    tasks: contextTasks,
    teamMembers,
    onlineUsers,
    onlineCount,
    onlineMembersCount,
    isAdmin,
    workspaceSettings,
    searchQuery,
    setSearchQuery,
  } = useApp();

  const compactCards = Boolean(workspaceSettings?.compactCards);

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

  const activeProjects = useMemo(() => {
    const base =
      Array.isArray(contextProjects) && contextProjects.length > 0
        ? contextProjects
        : fallbackProjects;
    const q = String(searchQuery || "").trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) =>
      String(p?.name || p?.title || "").toLowerCase().includes(q)
    );
  }, [contextProjects, searchQuery]);

  const { stats } = useMemo(() => {
    const tasksList = Array.isArray(contextTasks) ? contextTasks : [];
    const totalProjectsCount =
      Array.isArray(contextProjects) && contextProjects.length > 0
        ? contextProjects.length
        : fallbackProjects.length;
    const totalTasks = tasksList.length;
    const completedTasks = tasksList.filter((t) => {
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

    const liveMembersValue =
      typeof onlineMembersCount === "number" ? onlineMembersCount : 0;
    const liveTotalValue = typeof onlineCount === "number" ? onlineCount : 0;

    const nextStats = [
      {
        id: "projects",
        label: "Total Projects",
        value: totalProjectsCount,
        trend: "Active workspace",
        color: "blue",
      },
      {
        id: "tasks",
        label: "Total Tasks",
        value: totalTasks,
        trend: `${Array.isArray(teamMembers) ? teamMembers.length : 0} team members`,
        color: "indigo",
      },
      {
        id: "completed",
        label: "Completed Tasks",
        value: completedTasks,
        trend: `${completionPct}% done`,
        color: "green",
      },
      {
        id: "pending",
        label: "Pending Tasks",
        value: pendingTasks,
        trend: pendingTasks > 0 ? "Needs attention" : "All caught up",
        color: "amber",
      },
      {
        id: "online-members",
        label: "Online Members",
        value: liveMembersValue,
        trend: `${liveTotalValue} total online now`,
        color: "green",
      },
    ];

    return { stats: nextStats };
  }, [
    contextProjects,
    contextTasks,
    teamMembers,
    onlineMembersCount,
    onlineCount,
  ]);

  const safeOnlineUsers = Array.isArray(onlineUsers) ? onlineUsers : [];

  return (
    <div className="dashboard-page dashboard">
      <div className="dashboard-header">
        <div className="dashboard-heading__text">
          <h1>WorkPulse Dashboard</h1>
          <p className="dashboard-subtitle">
            {isAuthenticated && user
              ? `Welcome back, ${user.name || user.email} (${user.role || "Member"})`
              : "Welcome to WorkPulse — sign in to manage your workspace"}
          </p>
        </div>

        <div className="dashboard-actions">
          <input
            type="text"
            placeholder="Search projects..."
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

      {isAdmin && safeOnlineUsers.length > 0 && (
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
        </div>
      )}

      {/* Projects & Activity Section */}
      <div
        className="dashboard-main-grid dashboard-content-grid"
        style={{ marginTop: "24px" }}
      >
        <div className="dashboard-card dashboard-panel">
          <div className="card-header panel-header">
            <h3>Projects</h3>
            <Link to="/projects" className="view-all-link">
              View all
            </Link>
          </div>

          {activeProjects.length === 0 ? (
            <p>No matching projects found.</p>
          ) : (
            <div
              className="project-list"
              style={{ gap: compactCards ? "8px" : "12px" }}
            >
              {activeProjects.map((project, idx) => {
                const rawPct = Number(project?.progress ?? 0);
                const pct = Number.isNaN(rawPct)
                  ? 0
                  : Math.max(0, Math.min(100, rawPct));
                const isCompleted =
                  project?.status === "Completed" || pct === 100;

                return (
                  <div
                    key={project?.id ?? idx}
                    className="project-item"
                    style={
                      compactCards ? { padding: "10px 14px" } : undefined
                    }
                  >
                    <div className="project-info">
                      <h4>
                        {project?.name || project?.title || "Untitled Project"}
                      </h4>
                      <p>
                        {project?.category || "General"} • Lead:{" "}
                        <strong>{project?.lead || "Unassigned"}</strong>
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
            <h3>Recent Activity</h3>
          </div>
          <div className="activity-list">
            {recentActivities.map((act) => (
              <div key={act.id} className="activity-item">
                <span className="activity-dot" aria-hidden="true"></span>
                <div className="activity-content">
                  <p>
                    <strong>{act.user}</strong> {act.action}
                  </p>
                  <span>{act.time}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;