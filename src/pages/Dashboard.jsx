import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import AnalyticsSummary from "../components/AnalyticsSummary";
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

function normalizeStatus(task) {
  const st = String(task?.status || "").toLowerCase();
  if (task?.completed || st === "completed" || st === "done" || st === "shipped") {
    return "completed";
  }
  if (st === "review" || st === "in-review" || st === "in review") {
    return "review";
  }
  if (st === "in-progress" || st === "in progress" || st === "doing") {
    return "in-progress";
  }
  return "todo";
}

function getDeadlineBadge(dueDate) {
  if (!dueDate) return null;
  const parsed = new Date(dueDate);
  if (Number.isNaN(parsed.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((parsed - today) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return { text: `Overdue (${Math.abs(diffDays)}d)`, bg: "#fee2e2", color: "#b91c1c" };
  if (diffDays === 0) return { text: "Due Today", bg: "#fef3c7", color: "#b45309" };
  if (diffDays <= 3) return { text: `In ${diffDays}d`, bg: "#ffedd5", color: "#c2410c" };
  return { text: `In ${diffDays}d`, bg: "#e0f2fe", color: "#0369a1" };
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
    return logs.filter((log) => matchesCurrentUser(log, user)).slice(0, 6);
  }, [activityLogs, isAdmin, user]);

  // Productivity Charts Data
  const chartData = useMemo(() => {
    const counts = { todo: 0, "in-progress": 0, review: 0, completed: 0 };
    const priorities = { high: 0, medium: 0, low: 0 };

    visibleTasks.forEach((t) => {
      counts[normalizeStatus(t)] += 1;
      const p = String(t?.priority || "medium").toLowerCase();
      if (p.includes("high") || p.includes("urgent")) priorities.high += 1;
      else if (p.includes("low")) priorities.low += 1;
      else priorities.medium += 1;
    });

    const total = Math.max(1, visibleTasks.length);
    return {
      statusBars: [
        { label: "To Do", count: counts.todo, pct: Math.round((counts.todo / total) * 100), color: "#64748b" },
        { label: "In Progress", count: counts["in-progress"], pct: Math.round((counts["in-progress"] / total) * 100), color: "#2563eb" },
        { label: "Review", count: counts.review, pct: Math.round((counts.review / total) * 100), color: "#d97706" },
        { label: "Completed", count: counts.completed, pct: Math.round((counts.completed / total) * 100), color: "#16a34a" },
      ],
      priorityBars: [
        { label: "High / Urgent", count: priorities.high, pct: Math.round((priorities.high / total) * 100), color: "#dc2626" },
        { label: "Medium", count: priorities.medium, pct: Math.round((priorities.medium / total) * 100), color: "#d97706" },
        { label: "Low", count: priorities.low, pct: Math.round((priorities.low / total) * 100), color: "#0ea5e9" },
      ],
    };
  }, [visibleTasks]);

  // Upcoming Deadlines (next 7 days or overdue, non-completed)
  const upcomingDeadlines = useMemo(() => {
    return visibleTasks
      .filter((t) => normalizeStatus(t) !== "completed" && (t?.dueDate || t?.deadline))
      .map((t) => ({
        ...t,
        _due: t.dueDate || t.deadline,
        _time: new Date(t.dueDate || t.deadline).getTime(),
      }))
      .filter((t) => !Number.isNaN(t._time))
      .sort((a, b) => a._time - b._time)
      .slice(0, 5);
  }, [visibleTasks]);

  const safeOnlineUsers = Array.isArray(onlineUsers) ? onlineUsers : [];

  return (
    <div className="dashboard-page dashboard">
      <div className="dashboard-header">
        <div className="dashboard-heading__text">
          <h1>{isAdmin ? "Admin Control Dashboard" : "My Member Workspace"}</h1>
          <p className="dashboard-subtitle">
            {isAuthenticated && user
              ? isAdmin
                ? `Signed in as Admin (${user.name || user.email}) — Full team & live presence overview (${typeof onlineMembersCount === "number" ? onlineMembersCount : 0} members / ${typeof onlineCount === "number" ? onlineCount : 0} online)`
                : `Signed in as Member (${user.name || user.email}) — Showing your assigned work only`
              : "Welcome to WorkPulse — sign in to manage your workspace"}
          </p>
        </div>

        <div className="dashboard-actions">
          <input
            type="text"
            placeholder={isAdmin ? "Search projects & tasks..." : "Search my work..."}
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

      {/* Advanced KPI Overview */}
      <AnalyticsSummary projects={visibleProjects} tasks={visibleTasks} />

      {/* Productivity Charts + Upcoming Deadlines */}
      <div
        className="dashboard-main-grid dashboard-content-grid"
        style={{ marginTop: "8px", marginBottom: "20px" }}
      >
        <div className="dashboard-card dashboard-panel">
          <div className="card-header panel-header">
            <h3>Productivity & Task Breakdown</h3>
            <Link to="/tasks" className="view-all-link">
              Open Board
            </Link>
          </div>

          <div style={{ display: "grid", gap: "14px", marginTop: "8px" }}>
            {chartData.statusBars.map((bar) => (
              <div key={bar.label}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "12px",
                    fontWeight: 600,
                    marginBottom: "6px",
                    color: "var(--text-primary, #1e293b)",
                  }}
                >
                  <span>{bar.label}</span>
                  <span>
                    {bar.count} ({bar.pct}%)
                  </span>
                </div>
                <div
                  style={{
                    height: "10px",
                    width: "100%",
                    borderRadius: "999px",
                    backgroundColor: "#e2e8f0",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${bar.pct}%`,
                      backgroundColor: bar.color,
                      borderRadius: "999px",
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: "18px",
              paddingTop: "14px",
              borderTop: "1px solid #e2e8f0",
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            {chartData.priorityBars.map((p) => (
              <span
                key={p.label}
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  padding: "4px 10px",
                  borderRadius: "999px",
                  backgroundColor: "#f8fafc",
                  border: `1px solid ${p.color}40`,
                  color: p.color,
                }}
              >
                {p.label}: {p.count}
              </span>
            ))}
          </div>
        </div>

        <div className="dashboard-card dashboard-panel">
          <div className="card-header panel-header">
            <h3>Upcoming Deadlines</h3>
            <Link to="/tasks" className="view-all-link">
              View tasks
            </Link>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <p style={{ fontSize: "13px", color: "#64748b", margin: 0 }}>
              No upcoming deadlines scheduled.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "10px" }}>
              {upcomingDeadlines.map((task, idx) => {
                const badge = getDeadlineBadge(task._due);
                return (
                  <div
                    key={task?.id ?? idx}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      backgroundColor: "#f8fafc",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 600,
                          color: "#0f172a",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {task?.title || task?.name || "Untitled Task"}
                      </div>
                      <div style={{ fontSize: "11px", color: "#64748b", marginTop: "2px" }}>
                        {task?.assignee || "Unassigned"} • Due {task._due}
                      </div>
                    </div>
                    {badge && (
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: "999px",
                          backgroundColor: badge.bg,
                          color: badge.color,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {badge.text}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Admin Online Users Directory / Member Session Note */}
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
