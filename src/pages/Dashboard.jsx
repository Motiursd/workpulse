import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import "../styles/dashboard.css";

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
    workspaceSettings,
    searchQuery,
    setSearchQuery,
  } = useApp();

  const compactCards = Boolean(workspaceSettings?.compactCards);

  const activeProjects = useMemo(() => {
    const base =
      Array.isArray(contextProjects) && contextProjects.length > 0
        ? contextProjects
        : fallbackProjects;
    const q = String(searchQuery || "").trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) =>
      String(p.name || p.title || "").toLowerCase().includes(q)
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
      return st === "completed" || st === "done" || st === "shipped" || Boolean(t?.completed);
    }).length;
    const pendingTasks = Math.max(0, totalTasks - completedTasks);
    const completionPct =
      totalTasks > 0 ? ((completedTasks / totalTasks) * 100).toFixed(1) : "0.0";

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
    ];

    return { stats: nextStats };
  }, [contextProjects, contextTasks, teamMembers]);

  return (
    <div className="dashboard-page" style={{ padding: "20px" }}>
      <div
        className="dashboard-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "20px",
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>WorkPulse Dashboard</h1>
          <p style={{ margin: "4px 0 0" }}>
            {isAuthenticated && user
              ? `Welcome back, ${user.name || user.email} (${user.role || "Member"})`
              : "Welcome to WorkPulse — sign in to manage your workspace"}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          <input
            type="text"
            placeholder="Search projects..."
            value={searchQuery || ""}
            onChange={(e) => setSearchQuery?.(e.target.value)}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #ccc",
              minWidth: "220px",
            }}
          />

          {isAuthenticated && (
            <button
              type="button"
              onClick={logout}
              style={{
                padding: "8px 14px",
                borderRadius: "6px",
                border: "none",
                cursor: "pointer",
              }}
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

      {/* Projects & Activity Section */}
      <div className="dashboard-content-grid" style={{ marginTop: "24px" }}>
        <div className="dashboard-panel">
          <div className="panel-header">
            <h3>Projects</h3>
            <Link to="/projects">View all</Link>
          </div>

          {activeProjects.length === 0 ? (
            <p>No matching projects found.</p>
          ) : (
            <div className="project-list" style={{ gap: compactCards ? "8px" : "12px" }}>
              {activeProjects.map((project) => {
                const rawPct = Number(project.progress ?? 0);
                const pct = Number.isNaN(rawPct) ? 0 : Math.max(0, Math.min(100, rawPct));
                const isCompleted = project.status === "Completed" || pct === 100;

                return (
                  <div
                    key={project.id}
                    className="project-item"
                    style={compactCards ? { padding: "10px 14px" } : undefined}
                  >
                    <div className="project-info">
                      <h4>{project.name || project.title || "Untitled Project"}</h4>
                      <p>
                        {project.category || "General"} • Lead:{" "}
                        <strong>{project.lead || "Unassigned"}</strong>
                        {project.deadline ? ` • Due ${project.deadline}` : ""}
                      </p>
                    </div>

                    <div className="project-progress-box">
                      <div className="progress-meta">
                        <span
                          className={`status-badge ${
                            isCompleted ? "status-completed" : "status-progress"
                          }`}
                        >
                          {project.status || (isCompleted ? "Completed" : "In Progress")}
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

        <div className="dashboard-panel">
          <div className="panel-header">
            <h3>Recent Activity</h3>
          </div>
          <ul className="activity-list">
            {recentActivities.map((act) => (
              <li key={act.id} className="activity-item">
                <div>
                  <strong>{act.user}</strong> {act.action}
                </div>
                <small>{act.time}</small>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;