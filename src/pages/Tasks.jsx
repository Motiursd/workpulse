import React, { useEffect, useMemo, useState } from "react";
import "../styles/dashboard.css";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import TaskFilterBar from "../components/TaskFilterBar";
import ConfirmDialog from "../components/ConfirmDialog";

const ADMIN_EMAIL = "motiur0883@gmail.com";
const SETTINGS_STORAGE_KEY = "workpulse_workspace_settings_v1";
const LEGACY_PROJECT_NAMES = new Set([
  "website development",
  "mobile app design",
  "database management",
]);

function checkIsAdmin(user) {
  const role = String(user?.role || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  return role === "admin" || email === ADMIN_EMAIL;
}

function getWorkspacePrefs() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { defaultPriority: "Medium", compactCards: false };
    const parsed = JSON.parse(raw);
    return {
      defaultPriority: ["Low", "Medium", "High"].includes(parsed.defaultPriority)
        ? parsed.defaultPriority
        : "Medium",
      compactCards: Boolean(parsed.compactCards),
    };
  } catch {
    return { defaultPriority: "Medium", compactCards: false };
  }
}

const buildEmptyTaskForm = (
  defaultPriority = "Medium",
  defaultProject = "WorkPulse Core Platform"
) => ({
  title: "",
  project: defaultProject,
  assignee: "Motiur Rahman",
  priority: defaultPriority,
  status: "Todo",
  dueDate: "2026-12-18",
});

const statusOrder = ["Todo", "In Progress", "Completed"];

const PRIORITY_RANK = {
  high: 3,
  medium: 2,
  low: 1,
};

const PRIORITY_STYLES = {
  High: { bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
  Medium: { bg: "#fffbeb", color: "#b45309", border: "#fde68a" },
  Low: { bg: "#f1f5f9", color: "#475569", border: "#cbd5e1" },
};

function matchesStatusFilter(taskStatus, filterValue) {
  const f = String(filterValue || "all").toLowerCase();
  if (f === "all") return true;
  const s = String(taskStatus || "").toLowerCase();
  if (f === "todo") return s === "todo";
  if (f === "in-progress") return s === "in progress" || s === "in-progress";
  if (f === "done") return s === "completed" || s === "done";
  return true;
}

const Tasks = () => {
  const auth = useAuth();
  const isAdmin = checkIsAdmin(auth?.user);

  const {
    projects,
    tasks,
    teamMembers,
    loading,
    error,
    refreshAll,
    clearError,
    addTask,
    changeTaskStatus,
    removeTask,
  } = useApp();
  const { showToast } = useToast();

  const prefs = useMemo(() => getWorkspacePrefs(), []);

  const primaryProjectName = useMemo(() => {
    if (Array.isArray(projects) && projects.length > 0 && projects[0]?.name) {
      return projects[0].name;
    }
    return "WorkPulse Core Platform";
  }, [projects]);

  const resolveTaskProjectName = useMemo(() => {
    const validNames = new Set(
      (Array.isArray(projects) ? projects : [])
        .map((p) => String(p?.name || "").trim())
        .filter(Boolean)
    );

    return (rawProject) => {
      const cleaned = String(rawProject || "").trim();
      if (!cleaned) return primaryProjectName;
      if (
        validNames.size > 0 &&
        !validNames.has(cleaned) &&
        LEGACY_PROJECT_NAMES.has(cleaned.toLowerCase())
      ) {
        return primaryProjectName;
      }
      return cleaned;
    };
  }, [projects, primaryProjectName]);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [pendingDeleteTask, setPendingDeleteTask] = useState(null);
  const [localError, setLocalError] = useState(null);
  const [formData, setFormData] = useState(() =>
    buildEmptyTaskForm(prefs.defaultPriority, primaryProjectName)
  );

  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      project:
        !prev.project || LEGACY_PROJECT_NAMES.has(prev.project.toLowerCase())
          ? primaryProjectName
          : prev.project,
    }));
  }, [primaryProjectName]);

  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const displayError = localError || error;

  const handleToggleForm = () => {
    setLocalError(null);
    clearError();
    setShowForm((prev) => {
      const next = !prev;
      if (next) {
        const latestPrefs = getWorkspacePrefs();
        setFormData(
          buildEmptyTaskForm(latestPrefs.defaultPriority, primaryProjectName)
        );
      }
      return next;
    });
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!formData.title.trim() || submitting) return;

    const payload = {
      ...formData,
      title: formData.title.trim(),
      project: formData.project.trim() || primaryProjectName,
      assignee: formData.assignee.trim() || "Unassigned",
    };

    setSubmitting(true);
    setLocalError(null);
    clearError();

    try {
      await addTask(payload);
      const latestPrefs = getWorkspacePrefs();
      setFormData(
        buildEmptyTaskForm(latestPrefs.defaultPriority, primaryProjectName)
      );
      setShowForm(false);
      showToast("Task created.", "info");
    } catch (err) {
      const msg = err?.message || "Failed to create task.";
      setLocalError(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCycleStatus = async (task) => {
    if (!task) return;
    const currentIndex = statusOrder.indexOf(task.status);
    const nextStatus = statusOrder[(currentIndex + 1) % statusOrder.length];

    setLocalError(null);
    clearError();

    try {
      await changeTaskStatus(task.id, nextStatus);
      showToast(`Status updated to ${nextStatus}.`, "info");
    } catch (err) {
      const msg = err?.message || "Failed to update task status.";
      setLocalError(msg);
      showToast(msg, "error");
    }
  };

  const requestDeleteTask = (task) => {
    if (!isAdmin) {
      showToast("Only Admin can delete tasks.", "error");
      return;
    }
    if (!task || deletingId !== null) return;
    setPendingDeleteTask(task);
  };

  const handleConfirmDeleteTask = async () => {
    if (!isAdmin) {
      showToast("Only Admin can delete tasks.", "error");
      setPendingDeleteTask(null);
      return;
    }

    const target = pendingDeleteTask;
    if (!target || deletingId !== null) return;

    setLocalError(null);
    clearError();
    setDeletingId(target.id);

    try {
      await removeTask(target.id);
      setPendingDeleteTask(null);
      showToast("Task deleted.", "info");
    } catch (err) {
      const msg = err?.message || "Failed to delete task.";
      setLocalError(msg);
      showToast(msg, "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleResetFilters = () => {
    setSearchTerm("");
    setStatusFilter("all");
    setPriorityFilter("all");
    setSortBy("newest");
  };

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const pFilter = String(priorityFilter || "all").toLowerCase();

    const list = safeTasks.filter((task) => {
      if (!task) return false;
      const projectLabel = resolveTaskProjectName(task.project);
      const matchesSearch =
        !q ||
        (task.title || "").toLowerCase().includes(q) ||
        projectLabel.toLowerCase().includes(q) ||
        (task.assignee || "").toLowerCase().includes(q);

      const matchesStatus = matchesStatusFilter(task.status, statusFilter);

      const taskP = String(task.priority || "medium").toLowerCase();
      const matchesPriority = pFilter === "all" || taskP === pFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });

    if (sortBy === "priority") {
      return [...list].sort((a, b) => {
        const ra = PRIORITY_RANK[String(a.priority || "").toLowerCase()] || 0;
        const rb = PRIORITY_RANK[String(b.priority || "").toLowerCase()] || 0;
        return rb - ra;
      });
    }

    if (sortBy === "title") {
      return [...list].sort((a, b) =>
        String(a.title || "").localeCompare(String(b.title || ""))
      );
    }

    return list;
  }, [
    safeTasks,
    searchTerm,
    statusFilter,
    priorityFilter,
    sortBy,
    resolveTaskProjectName,
  ]);

  const stats = useMemo(() => {
    return {
      total: safeTasks.length,
      todo: safeTasks.filter((t) => String(t.status).toLowerCase() === "todo")
        .length,
      inProgress: safeTasks.filter(
        (t) => String(t.status).toLowerCase() === "in progress"
      ).length,
      completed: safeTasks.filter(
        (t) => String(t.status).toLowerCase() === "completed"
      ).length,
    };
  }, [safeTasks]);

  const getStatusBadgeClass = (status) => {
    if (status === "Completed") return "status-completed";
    if (status === "In Progress") return "status-progress";
    return "";
  };

  const projectOptions = useMemo(() => {
    const names = (Array.isArray(projects) ? projects : [])
      .map((p) => p?.name)
      .filter(Boolean);
    return names.length > 0 ? names : [primaryProjectName];
  }, [projects, primaryProjectName]);

  const memberOptions = useMemo(() => {
    const names = (Array.isArray(teamMembers) ? teamMembers : [])
      .map((m) => m?.name)
      .filter(Boolean);
    return names.length > 0
      ? names
      : ["Motiur Rahman", "Estiak Ahmed", "Nafis Chowdhury"];
  }, [teamMembers]);

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <div>
          <h1>Tasks</h1>
          <p className="dashboard-subtitle">
            Assign tasks, update execution status, and filter by priority or progress.
          </p>
        </div>
        <div className="dashboard-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={handleToggleForm}
          >
            {showForm ? "Close Form" : "+ Add Task"}
          </button>
        </div>
      </div>

      {displayError && (
        <div
          className="dashboard-card"
          style={{
            marginBottom: "16px",
            border: "1px solid #fecaca",
            backgroundColor: "#fef2f2",
            color: "#b91c1c",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <span>{displayError}</span>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setLocalError(null);
              refreshAll();
            }}
          >
            Retry
          </button>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "12px",
          marginBottom: "18px",
        }}
      >
        <div className="dashboard-card" style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
            Total Tasks
          </div>
          <div
            style={{
              fontSize: "22px",
              fontWeight: 700,
              color: "#0f172a",
              marginTop: "4px",
            }}
          >
            {loading && safeTasks.length === 0 ? "..." : stats.total}
          </div>
        </div>
        <div className="dashboard-card" style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
            Todo
          </div>
          <div
            style={{
              fontSize: "22px",
              fontWeight: 700,
              color: "#475569",
              marginTop: "4px",
            }}
          >
            {loading && safeTasks.length === 0 ? "..." : stats.todo}
          </div>
        </div>
        <div className="dashboard-card" style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
            In Progress
          </div>
          <div
            style={{
              fontSize: "22px",
              fontWeight: 700,
              color: "#2563eb",
              marginTop: "4px",
            }}
          >
            {loading && safeTasks.length === 0 ? "..." : stats.inProgress}
          </div>
        </div>
        <div className="dashboard-card" style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
            Completed
          </div>
          <div
            style={{
              fontSize: "22px",
              fontWeight: 700,
              color: "#16a34a",
              marginTop: "4px",
            }}
          >
            {loading && safeTasks.length === 0 ? "..." : stats.completed}
          </div>
        </div>
      </div>

      {showForm && (
        <div className="dashboard-card" style={{ marginBottom: "20px" }}>
          <div className="card-header">
            <h3>Create New Task</h3>
          </div>

          <form
            onSubmit={handleCreateTask}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "14px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>
                Task Title
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Build login form validation"
                value={formData.title}
                onChange={(e) =>
                  setFormData({ ...formData, title: e.target.value })
                }
                style={{
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Project</label>
              <select
                value={formData.project}
                onChange={(e) =>
                  setFormData({ ...formData, project: e.target.value })
                }
                style={{
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              >
                {projectOptions.map((projName) => (
                  <option key={projName} value={projName}>
                    {projName}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Assignee</label>
              <select
                value={formData.assignee}
                onChange={(e) =>
                  setFormData({ ...formData, assignee: e.target.value })
                }
                style={{
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              >
                {memberOptions.map((memberName) => (
                  <option key={memberName} value={memberName}>
                    {memberName}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Priority</label>
              <select
                value={formData.priority}
                onChange={(e) =>
                  setFormData({ ...formData, priority: e.target.value })
                }
                style={{
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Status</label>
              <select
                value={formData.status}
                onChange={(e) =>
                  setFormData({ ...formData, status: e.target.value })
                }
                style={{
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              >
                <option value="Todo">Todo</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>
                Due Date
              </label>
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) =>
                  setFormData({ ...formData, dueDate: e.target.value })
                }
                style={{
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                }}
              />
            </div>

            <div
              style={{
                gridColumn: "1 / -1",
                display: "flex",
                justifyContent: "flex-end",
              }}
            >
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? "Saving..." : "Create Task"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="dashboard-card">
        <TaskFilterBar
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          priorityFilter={priorityFilter}
          onPriorityChange={setPriorityFilter}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onReset={handleResetFilters}
        />

        <div
          className="project-list"
          style={{ gap: prefs.compactCards ? "8px" : "12px" }}
        >
          {loading && safeTasks.length === 0 ? (
            <p className="dashboard-subtitle">Loading tasks...</p>
          ) : filteredTasks.length === 0 ? (
            <p className="dashboard-subtitle">No matching tasks found.</p>
          ) : (
            filteredTasks.map((task, idx) => {
              const title = task.title || "Untitled Task";
              const projectLabel = resolveTaskProjectName(task.project);
              const assigneeLabel = task.assignee || "Unassigned";
              const priorityLabel = ["High", "Medium", "Low"].includes(task.priority)
                ? task.priority
                : "Medium";
              const pStyle = PRIORITY_STYLES[priorityLabel] || PRIORITY_STYLES.Medium;
              const statusLabel = task.status || "Todo";

              return (
                <div
                  key={task.id ?? idx}
                  className="project-item"
                  style={prefs.compactCards ? { padding: "10px 14px" } : undefined}
                >
                  <div className="project-info">
                    <h4>{title}</h4>
                    <p>
                      Project: <strong>{projectLabel}</strong> • Assignee:{" "}
                      <strong>{assigneeLabel}</strong>
                      {task.dueDate ? ` • Due ${task.dueDate}` : ""}
                    </p>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        padding: "4px 10px",
                        borderRadius: "999px",
                        fontSize: "12px",
                        fontWeight: 600,
                        backgroundColor: pStyle.bg,
                        color: pStyle.color,
                        border: `1px solid ${pStyle.border}`,
                      }}
                    >
                      {priorityLabel}
                    </span>

                    <span className={`status-badge ${getStatusBadgeClass(statusLabel)}`}>
                      {statusLabel}
                    </span>

                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleCycleStatus(task)}
                    >
                      Next Status
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={deletingId === task.id}
                        onClick={() => requestDeleteTask(task)}
                        style={{ color: "#dc2626", borderColor: "#fecaca" }}
                      >
                        {deletingId === task.id ? "Deleting..." : "Delete"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {isAdmin && (
        <ConfirmDialog
          isOpen={Boolean(pendingDeleteTask)}
          title="Delete Task"
          message={`Delete "${
            pendingDeleteTask?.title || "this task"
          }"? This action cannot be undone.`}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          danger={true}
          loading={deletingId !== null}
          onConfirm={handleConfirmDeleteTask}
          onCancel={() => {
            if (deletingId === null) setPendingDeleteTask(null);
          }}
        />
      )}
    </div>
  );
};

export default Tasks;