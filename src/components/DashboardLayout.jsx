import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import "../styles/dashboard.css";
import "../styles/global.css";

function isAdminUser(user) {
  return String(user?.role || "").trim().toLowerCase() === "admin";
}

function getOwnerEmail(item) {
  return String(
    item?.userEmail ||
      item?.assigneeEmail ||
      item?.createdByEmail ||
      item?.ownerEmail ||
      item?.email ||
      ""
  )
    .trim()
    .toLowerCase();
}

function getOwnerId(item) {
  return String(
    item?.userId || item?.assigneeId || item?.createdById || item?.ownerId || ""
  ).trim();
}

function getOwnerName(item) {
  const raw = String(
    item?.assignee ||
      item?.memberName ||
      item?.userName ||
      item?.ownerName ||
      item?.createdBy ||
      ""
  ).trim();
  return raw || "Team Member";
}

function isOwnedByCurrentUser(item, currentUser) {
  if (!currentUser) return false;

  const myEmail = String(currentUser.email || "").trim().toLowerCase();
  const myId = String(currentUser.id || "").trim();
  const myName = String(currentUser.name || "").trim().toLowerCase();

  const itemEmail = getOwnerEmail(item);
  const itemId = getOwnerId(item);
  const itemName = getOwnerName(item).toLowerCase();

  if (myEmail && itemEmail) return itemEmail === myEmail;
  if (myId && itemId) return itemId === myId;
  if (myName && itemName && itemName !== "team member") {
    return itemName === myName;
  }

  return !itemEmail && !itemId;
}

function filterItemsForUser(items, currentUser) {
  if (!Array.isArray(items) || !currentUser) return [];
  if (isAdminUser(currentUser)) return items;
  return items.filter((item) => isOwnedByCurrentUser(item, currentUser));
}

function isCompletedStatus(status, completedFlag) {
  if (Boolean(completedFlag)) return true;
  const normalized = String(status || "").trim().toLowerCase();
  return (
    normalized === "completed" ||
    normalized === "done" ||
    normalized === "shipped"
  );
}

function ConfirmDeleteModal({ target, busy, onCancel, onConfirm }) {
  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, busy, onCancel]);

  if (!target) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-task-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          backgroundColor: "var(--bg-surface)",
          color: "var(--text-primary)",
          border: "1px solid var(--border-subtle)",
          borderRadius: "var(--radius-lg)",
          padding: "22px",
          boxShadow: "var(--shadow-md)",
        }}
      >
        <h3 id="delete-task-title" style={{ margin: "0 0 8px", fontSize: "17px" }}>
          Delete Task?
        </h3>
        <p style={{ margin: 0, fontSize: "14px", color: "var(--text-secondary)" }}>
          Are you sure you want to delete <strong>&ldquo;{target.title}&rdquo;</strong>?
          This action cannot be undone.
        </p>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
            marginTop: "20px",
          }}
        >
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            style={{
              padding: "10px 16px",
              borderRadius: "var(--radius-md)",
              border: "none",
              backgroundColor: "var(--danger)",
              color: "#ffffff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {busy ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

function DashboardLayout({ onCreateProject, projectsData, tasksData }) {
  const navigate = useNavigate();
  const auth = useAuth();
  const app = useApp();
  const toast = useToast();

  const user = auth?.user;
  const adminView = isAdminUser(user);

  const [selectedMember, setSelectedMember] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [localSearch, setLocalSearch] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);

  const {
    projects: contextProjects,
    tasks: contextTasks,
    activityLogs = [],
    changeTaskStatus,
    deleteTask,
    loading = false,
    error = "",
    refreshAll,
  } = app || {};

  const rawProjects = useMemo(
    () => (Array.isArray(projectsData) ? projectsData : Array.isArray(contextProjects) ? contextProjects : []),
    [projectsData, contextProjects]
  );

  const rawTasks = useMemo(
    () => (Array.isArray(tasksData) ? tasksData : Array.isArray(contextTasks) ? contextTasks : []),
    [tasksData, contextTasks]
  );

  const activeProjects = useMemo(
    () => filterItemsForUser(rawProjects, user),
    [rawProjects, user]
  );

  const activeTasks = useMemo(
    () => filterItemsForUser(rawTasks, user),
    [rawTasks, user]
  );

  const memberFilterOptions = useMemo(() => {
    if (!adminView) return [];
    const set = new Set();
    [...rawProjects, ...rawTasks].forEach((item) => {
      const label = getOwnerEmail(item) || getOwnerName(item);
      if (label && label !== "team member") set.add(label);
    });
    return ["ALL", ...Array.from(set)];
  }, [adminView, rawProjects, rawTasks]);

  const liveWorkFeed = useMemo(() => {
    const taskFeed = activeTasks.map((task, idx) => {
      const done = isCompletedStatus(task?.status, task?.completed);
      return {
        id: task?.id ?? `task-${idx}`,
        type: "Task",
        title: task?.title || task?.name || "Untitled Task",
        projectName: task?.projectName || task?.project || "General",
        status: done ? "Completed" : task?.status || "In Progress",
        completed: done,
        member: getOwnerEmail(task) || getOwnerName(task),
      };
    });

    const projectFeed = activeProjects.map((project, idx) => {
      const done = isCompletedStatus(project?.status, Number(project?.progress) >= 100);
      return {
        id: project?.id ?? `project-${idx}`,
        type: "Project",
        title: project?.name || project?.title || "Untitled Project",
        projectName: project?.category || "General",
        status: done ? "Completed" : project?.status || "Active",
        completed: done,
        member: getOwnerEmail(project) || getOwnerName(project),
      };
    });

    const query = localSearch.trim().toLowerCase();

    return [...taskFeed, ...projectFeed].filter((entry) => {
      if (adminView && selectedMember !== "ALL") {
        if (entry.member.toLowerCase() !== selectedMember.toLowerCase()) return false;
      }
      if (selectedStatus === "COMPLETED" && !entry.completed) return false;
      if (selectedStatus === "IN_PROGRESS" && entry.completed) return false;

      if (query) {
        const hay = `${entry.title} ${entry.projectName} ${entry.member} ${entry.status}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [activeTasks, activeProjects, adminView, selectedMember, selectedStatus, localSearch]);

  const visibleActivityLogs = useMemo(() => {
    if (!Array.isArray(activityLogs)) return [];
    if (adminView) return activityLogs.slice(0, 8);
    const myEmail = String(user?.email || "").trim().toLowerCase();
    return activityLogs
      .filter((log) => !log.userEmail || log.userEmail.toLowerCase() === myEmail)
      .slice(0, 8);
  }, [activityLogs, adminView, user?.email]);

  const stats = useMemo(() => {
    const totalProjects = activeProjects.length;
    const totalTasks = activeTasks.length;
    const completedTasks = activeTasks.filter((t) =>
      isCompletedStatus(t?.status, t?.completed)
    ).length;
    const pendingTasks = Math.max(0, totalTasks - completedTasks);

    return [
      { title: "Total Projects", value: totalProjects },
      { title: "Total Tasks", value: totalTasks },
      { title: "Completed Tasks", value: completedTasks },
      { title: "Pending Tasks", value: pendingTasks },
    ];
  }, [activeProjects, activeTasks]);

  const recentProjects = useMemo(() => {
    return activeProjects.slice(0, 5).map((project, idx) => {
      const rawProgress = Number(project?.progress ?? 0);
      const progress = Number.isFinite(rawProgress)
        ? Math.max(0, Math.min(100, rawProgress))
        : 0;
      return {
        id: project?.id ?? idx,
        name: project?.name || project?.title || "Untitled Project",
        category: project?.category || "General",
        progress,
        status: project?.status || (progress >= 100 ? "Completed" : "In Progress"),
        member: getOwnerEmail(project) || getOwnerName(project),
      };
    });
  }, [activeProjects]);

  const pushToast = (message, type = "info") => {
    if (typeof toast?.showToast === "function") {
      toast.showToast(message, type);
    } else if (typeof toast?.[type] === "function") {
      toast[type](message);
    }
  };

  const handleCreateClick = () => {
    if (typeof onCreateProject === "function") {
      onCreateProject();
      return;
    }
    pushToast("Opening project workspace...", "info");
    navigate("/app/projects");
  };

  const handleQuickStatusChange = async (taskId, nextStatus) => {
    if (typeof changeTaskStatus !== "function") return;
    setUpdatingId(taskId);
    try {
      await changeTaskStatus(taskId, nextStatus);
      pushToast(`Task marked as ${nextStatus}`, "success");
    } catch (err) {
      pushToast(err?.message || "Failed to update status", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || !adminView || typeof deleteTask !== "function") return;
    const { id, title } = pendingDelete;
    setUpdatingId(id);
    try {
      await deleteTask(id);
      pushToast(`Deleted task "${title}"`, "info");
      setPendingDelete(null);
    } catch (err) {
      pushToast(err?.message || "Failed to delete task", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  const firstName =
    typeof user?.name === "string" && user.name.trim()
      ? `, ${user.name.trim().split(/\s+/)[0]}`
      : "";

  const controlStyle = {
    padding: "6px 10px",
    borderRadius: "var(--radius-md)",
    border: "1px solid var(--border-strong)",
    backgroundColor: "var(--bg-surface)",
    color: "var(--text-primary)",
    fontSize: "13px",
  };

  return (
    <section className="dashboard" aria-label="Dashboard Overview">
      <div className="dashboard-heading">
        <div className="dashboard-heading__text">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h1>Dashboard</h1>
            <span
              className={`status-badge ${adminView ? "status-progress" : ""}`}
              style={!adminView ? { backgroundColor: "var(--bg-subtle)", color: "var(--text-secondary)" } : undefined}
            >
              {adminView ? "Admin • All Live" : "Member • My Live"}
            </span>
          </div>
          <p className="dashboard-subtitle">
            Welcome back{firstName}!{" "}
            {adminView
              ? "Viewing live work across all team members."
              : "Here is your personal live workspace overview."}
          </p>
        </div>

        <div className="dashboard-actions">
          <button type="button" className="create-project-btn" onClick={handleCreateClick}>
            + Create Project
          </button>
        </div>
      </div>

      {error && (
        <div
          className="dashboard-card"
          role="alert"
          style={{
            marginBottom: "16px",
            borderColor: "color-mix(in srgb, var(--danger) 40%, transparent)",
            backgroundColor: "color-mix(in srgb, var(--danger) 8%, var(--bg-surface))",
            color: "var(--danger)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{error}</span>
          {typeof refreshAll === "function" && (
            <button type="button" className="btn-secondary" onClick={refreshAll}>
              Retry
            </button>
          )}
        </div>
      )}

      <div className="stats-container" role="region" aria-label="Summary Statistics">
        {stats.map((stat) => (
          <div className="stat-card" key={stat.title}>
            <p className="stat-card__label">{stat.title}</p>
            <h2 className="stat-card__value">
              {loading && activeProjects.length === 0 && activeTasks.length === 0
                ? "—"
                : stat.value}
            </h2>
          </div>
        ))}
      </div>

      <section className="recent-projects" aria-label="Live Work Feed">
        <div className="section-heading">
          <h2>{adminView ? "Live Work (All Persons)" : "My Live Work"}</h2>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search task, project, member..."
              aria-label="Search live work"
              style={{ ...controlStyle, minWidth: "180px" }}
            />

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              aria-label="Filter live work by status"
              style={controlStyle}
            >
              <option value="ALL">All Status</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>

            {adminView && memberFilterOptions.length > 1 && (
              <select
                value={selectedMember}
                onChange={(e) => setSelectedMember(e.target.value)}
                aria-label="Filter live work by member"
                style={controlStyle}
              >
                {memberFilterOptions.map((option) => (
                  <option key={option} value={option}>
                    {option === "ALL" ? "All Members" : option}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="project-list">
          {loading && liveWorkFeed.length === 0 ? (
            [0, 1, 2].map((n) => (
              <div className="project-item" key={n} style={{ opacity: 0.7 }}>
                <div className="project-info">
                  <div style={{ height: 14, width: "55%", background: "var(--bg-subtle)", borderRadius: 6, marginBottom: 8 }} />
                  <div style={{ height: 11, width: "35%", background: "var(--bg-subtle)", borderRadius: 6 }} />
                </div>
              </div>
            ))
          ) : liveWorkFeed.length === 0 ? (
            <p className="dashboard-subtitle">No matching live tasks or projects found.</p>
          ) : (
            liveWorkFeed.slice(0, 10).map((item) => {
              const isTaskItem = item.type === "Task";
              return (
                <div className="project-item" key={`${item.type}-${item.id}`}>
                  <div className="project-info">
                    <h3>[{item.type}] {item.title}</h3>
                    <p>{item.projectName} • {item.member}</p>
                  </div>

                  <div className="project-progress" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span className={`status-badge ${item.completed ? "status-completed" : "status-progress"}`}>
                      {item.status}
                    </span>

                    {isTaskItem && typeof changeTaskStatus === "function" && (
                      <select
                        value={item.completed ? "Completed" : "In Progress"}
                        disabled={updatingId === item.id}
                        onChange={(e) => handleQuickStatusChange(item.id, e.target.value)}
                        aria-label={`Change status for ${item.title}`}
                        style={{ ...controlStyle, padding: "4px 8px", fontSize: "12px" }}
                      >
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    )}

                    {isTaskItem && adminView && typeof deleteTask === "function" && (
                      <button
                        type="button"
                        disabled={updatingId === item.id}
                        onClick={() => setPendingDelete({ id: item.id, title: item.title })}
                        aria-label={`Delete task ${item.title}`}
                        style={{
                          padding: "4px 10px",
                          borderRadius: "var(--radius-sm)",
                          border: "1px solid color-mix(in srgb, var(--danger) 40%, transparent)",
                          backgroundColor: "color-mix(in srgb, var(--danger) 10%, transparent)",
                          color: "var(--danger)",
                          fontSize: "12px",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="recent-projects" aria-label="Recent Projects">
        <div className="section-heading">
          <h2>{adminView ? "Recent Projects (All)" : "My Recent Projects"}</h2>
          <Link to="/app/projects" className="view-all-link">View All</Link>
        </div>

        <div className="project-list">
          {loading && recentProjects.length === 0 ? (
            <p className="dashboard-subtitle">Loading projects...</p>
          ) : recentProjects.length === 0 ? (
            <p className="dashboard-subtitle">
              No projects yet. Click &ldquo;+ Create Project&rdquo; to get started.
            </p>
          ) : (
            recentProjects.map((project) => {
              const isCompleted =
                String(project.status).toLowerCase() === "completed" || project.progress >= 100;

              return (
                <div className="project-item" key={project.id}>
                  <div className="project-info">
                    <h3>{project.name}</h3>
                    <p>{project.category}{adminView ? ` • ${project.member}` : ""}</p>
                  </div>

                  <div className="project-progress">
                    <div className="progress-label">
                      <span className={`status-badge ${isCompleted ? "status-completed" : "status-progress"}`}>
                        {project.status}
                      </span>
                      <span>{project.progress}%</span>
                    </div>

                    <div
                      className="progress-bar"
                      role="progressbar"
                      aria-label={`${project.name} progress`}
                      aria-valuenow={project.progress}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`progress-fill ${isCompleted ? "fill-green" : "fill-blue"}`}
                        style={{ width: `${project.progress}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="recent-projects" aria-label="Live Activity Timeline">
        <div className="section-heading">
          <h2>{adminView ? "Live Activity Log (All Team)" : "My Activity Log"}</h2>
          <span className="dashboard-subtitle">Real-Time</span>
        </div>

        <div className="project-list">
          {visibleActivityLogs.length === 0 ? (
            <p className="dashboard-subtitle">No recent activity recorded yet.</p>
          ) : (
            visibleActivityLogs.map((log) => (
              <div className="project-item" key={log.id}>
                <div className="project-info">
                  <h3 style={{ fontSize: "14px", fontWeight: 600 }}>{log.message}</h3>
                  <p>
                    {new Date(log.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })}
                  </p>
                </div>
                <span className="status-badge status-progress">Live</span>
              </div>
            ))
          )}
        </div>
      </section>

      <ConfirmDeleteModal
        target={pendingDelete}
        busy={pendingDelete && updatingId === pendingDelete.id}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}

export default DashboardLayout;
