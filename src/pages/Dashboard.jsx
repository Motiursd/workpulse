import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import "../styles/dashboard.css";

const TASKS_STORAGE_KEY = "workpulse_tasks_v1";
const SETTINGS_STORAGE_KEY = "workpulse_workspace_settings_v1";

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

function readStoredTasks() {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readCompactPref() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return false;
    return Boolean(JSON.parse(raw)?.compactCards);
  } catch {
    return false;
  }
}

const Dashboard = () => {
  const compactCards = readCompactPref();

  const { stats, projects } = useMemo(() => {
    const storedTasks = readStoredTasks();
    const totalTasks = storedTasks ? storedTasks.length : 48;
    const completedTasks = storedTasks
      ? storedTasks.filter((t) => String(t.status || "").toLowerCase() === "completed").length
      : 32;
    const pendingTasks = Math.max(0, totalTasks - completedTasks);
    const completionPct =
      totalTasks > 0 ? ((completedTasks / totalTasks) * 100).toFixed(1) : "0.0";

    const nextStats = [
      {
        id: "projects",
        label: "Total Projects",
        value: fallbackProjects.length,
        trend: "Active workspace",
        color: "blue",
      },
      {
        id: "tasks",
        label: "Total Tasks",
        value: totalTasks,
        trend: storedTasks ? "Synced with My Tasks" : "+8 this week",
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

    return { stats: nextStats, projects: fallbackProjects };
  }, []);

  return (
    <div className="dashboard-container">
      {/* Header */}
      <div className="dashboard-header">
        <div>
          <h1>Dashboard</h1>
          <p className="dashboard-subtitle">
            Welcome back! Here is an overview of your team&apos;s workspace and project progress.
          </p>
        </div>
        <div className="dashboard-actions">
          <Link to="/tasks" className="btn-secondary">
            View Tasks
          </Link>
          <Link to="/projects" className="btn-primary">
            + Create Project
          </Link>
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

      {/* Main Content Grid */}
      <div className="dashboard-main-grid">
        {/* Recent Projects */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Recent Projects</h3>
            <Link to="/projects" className="view-all-link">
              View All →
            </Link>
          </div>

          <div className="project-list" style={{ gap: compactCards ? "8px" : "12px" }}>
            {projects.map((project) => {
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
                    <h4>{project.name || "Untitled Project"}</h4>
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
        </div>

        {/* Recent Activity */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Team Activity</h3>
            <Link to="/team" className="view-all-link">
              Team →
            </Link>
          </div>

          <div className="activity-list">
            {recentActivities.map((act) => (
              <div key={act.id} className="activity-item">
                <div className="activity-dot"></div>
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