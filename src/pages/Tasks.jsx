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

function matchesCurrentUserTask(task, user) {
  const email = String(user?.email || "").trim().toLowerCase();
  const name = String(user?.name || "").trim().toLowerCase();
  const emailPrefix = email.includes("@") ? email.split("@")[0] : "";

  const itemEmail = String(
    task?.userEmail || task?.email || task?.assigneeEmail || ""
  )
    .trim()
    .toLowerCase();
  const itemAssignee = String(
    task?.assignee || task?.userName || task?.ownerName || ""
  )
    .trim()
    .toLowerCase();

  if (email && itemEmail && itemEmail === email) return true;
  if (
    itemAssignee &&
    ((name && itemAssignee === name) ||
      (email && itemAssignee === email) ||
      (emailPrefix && itemAssignee === emailPrefix))
  ) {
    return true;
  }
  return false;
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

const KANBAN_COLUMNS = [
  { key: "Todo", label: "Todo", accent: "#64748b" },
  { key: "In Progress", label: "In Progress", accent: "#2563eb" },
  { key: "Completed", label: "Completed", accent: "#16a34a" },
];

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

function normalizeBoardStatus(status) {
  const s = String(status || "").trim().toLowerCase();
  if (s === "completed" || s === "done" || s === "shipped") return "Completed";
  if (s === "in progress" || s === "in-progress" || s === "doing" || s === "review") {
    return "In Progress";
  }
  return "Todo";
}

function getDueState(task) {
  const normalized = normalizeBoardStatus(task?.status);
  if (normalized === "Completed") return null;
  if (!task?.dueDate) return null;
  const parsed = new Date(task.dueDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((parsed - today) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return {
      text: `Overdue (${Math.abs(diffDays)}d)`,
      bg: "#fef2f2",
      color: "#b91c1c",
      border: "#fecaca",
    };
  }
  if (diffDays === 0) {
    return {
      text: "Due Today",
      bg: "#fffbeb",
      color: "#b45309",
      border: "#fde68a",
    };
  }
  if (diffDays <= 3) {
    return {
      text: `In ${diffDays}d`,
      bg: "#fff7ed",
      color: "#c2410c",
      border: "#fed7aa",
    };
  }
  return {
    text: `In ${diffDays}d`,
    bg: "#eff6ff",
    color: "#1d4ed8",
    border: "#bfdbfe",
  };
}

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
  const currentUser = auth?.user;
  const isAdmin = checkIsAdmin(currentUser);

  const {
    projects,
    tasks,
    teamMembers,
    loading,
    error,
    refreshAll,
    addTask,
    changeTaskStatus,
    deleteTask,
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

  const [viewMode, setViewMode] = useState("board");
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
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
  const roleScopedTasks = useMemo(() => {
    if (isAdmin) return safeTasks;
    return safeTasks.filter((task) => matchesCurrentUserTask(task, currentUser));
  }, [safeTasks, isAdmin, currentUser]);

  const displayError = localError || error;

  const handleToggleForm = () => {
    if (!isAdmin) {
      showToast("Only Admin can add tasks.", "error");
      return;
    }
    setLocalError(null);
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
    if (!isAdmin) {
      showToast("Only Admin can add tasks.", "error");
      return;
    }
    if (!formData.title.trim() || submitting) return;

    const payload = {
      ...formData,
      title: formData.title.trim(),
      project: formData.project.trim() || primaryProjectName,
      assignee: formData.assignee.trim() || "Unassigned",
    };

    setSubmitting(true);
    setLocalError(null);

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

  const applyTaskStatus = async (task, nextStatus) => {
    if (!task) return;
    if (!isAdmin) {
      showToast("Only Admin can change task status.", "error");
      return;
    }
    if (normalizeBoardStatus(task.status) === nextStatus) return;

    setLocalError(null);
    setUpdatingStatusId(task.id);

    try {
      await changeTaskStatus(task.id, nextStatus);
      showToast(`Status updated to ${nextStatus}.`, "info");
    } catch (err) {
      const msg = err?.message || "Failed to update task status.";
      setLocalError(msg);
      showToast(msg, "error");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleCycleStatus = async (task) => {
    if (!task) return;
    const currentNormalized = normalizeBoardStatus(task.status);
    const currentIndex = statusOrder.indexOf(currentNormalized);
    const nextStatus = statusOrder[(currentIndex + 1) % statusOrder.length];
    await applyTaskStatus(task, nextStatus);
  };

  const handleDragStart = (e, task) => {
    if (!isAdmin || !task) return;
    setDraggedTaskId(task.id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(task.id));
  };

  const handleDragOverColumn = (e, columnKey) => {
    if (!isAdmin) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== columnKey) {
      setDragOverColumn(columnKey);
    }
  };

  const handleDropOnColumn = async (e, columnKey) => {
    e.preventDefault();
    const rawId = e.dataTransfer.getData("text/plain");
    const targetId = draggedTaskId ?? rawId;
    setDraggedTaskId(null);
    setDragOverColumn(null);

    if (!isAdmin || targetId === null || targetId === undefined) return;
    const draggedTask = filteredTasks.find(
      (t) => String(t.id) === String(targetId)
    );
    if (!draggedTask) return;
    await applyTaskStatus(draggedTask, columnKey);
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverColumn(null);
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
    setDeletingId(target.id);

    try {
      await deleteTask(target.id);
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

    const list = roleScopedTasks.filter((task) => {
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
    roleScopedTasks,
    searchTerm,
    statusFilter,
    priorityFilter,
    sortBy,
    resolveTaskProjectName,
  ]);

  const groupedTasks = useMemo(() => {
    const buckets = {
      Todo: [],
      "In Progress": [],
      Completed: [],
    };
    filteredTasks.forEach((task) => {
      const bucketKey = normalizeBoardStatus(task.status);
      buckets[bucketKey].push(task);
    });
    return buckets;
  }, [filteredTasks]);

  const stats = useMemo(() => {
    return {
      total: roleScopedTasks.length,
      todo: roleScopedTasks.filter(
        (t) => normalizeBoardStatus(t.status) === "Todo"
      ).length,
      inProgress: roleScopedTasks.filter(
        (t) => normalizeBoardStatus(t.status) === "In Progress"
      ).length,
      completed: roleScopedTasks.filter(
        (t) => normalizeBoardStatus(t.status) === "Completed"
      ).length,
    };
  }, [roleScopedTasks]);

  const getStatusBadgeClass = (status) => {
    const normalized = normalizeBoardStatus(status);
    if (normalized === "Completed") return "status-completed";
    if (normalized === "In Progress") return "status-progress";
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
          <h1>{isAdmin ? "Tasks" : "My Tasks"}</h1>
          <p className="dashboard-subtitle">
            {isAdmin
              ? "Drag cards across Kanban columns, manage priorities and deadlines, or switch to list view."
              : "Live view of tasks assigned to your account."}
          </p>
        </div>
        <div className="dashboard-actions">
          <div style={{ display: "inline-flex", gap: "6px" }}>
            <button
              type="button"
              className={viewMode === "board" ? "btn-primary" : "btn-secondary"}
              onClick={() => setViewMode("board")}
            >
              Kanban Board
            </button>
            <button
              type="button"
              className={viewMode === "list" ? "btn-primary" : "btn-secondary"}
              onClick={() => setViewMode("list")}
            >
              List View
            </button>
          </div>
          {isAdmin && (
            <button
              type="button"
              className="btn-primary"
              onClick={handleToggleForm}
            >
              {showForm ? "Close Form" : "+ Add Task"}
            </button>
          )}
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
            {loading && roleScopedTasks.length === 0 ? "..." : stats.total}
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
            {loading && roleScopedTasks.length === 0 ? "..." : stats.todo}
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
            {loading && roleScopedTasks.length === 0 ? "..." : stats.inProgress}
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
            {loading && roleScopedTasks.length === 0 ? "..." : stats.completed}
          </div>
        </div>
      </div>

      {isAdmin && showForm && (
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
              <label style={{ fontSize: "13px", fontWeight: 600 }}>
                Assignee
              </label>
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
              <label style={{ fontSize: "13px", fontWeight: 600 }}>
                Priority
              </label>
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
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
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
                gap: "10px",
              }}
            >
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? "Creating..." : "Create Task"}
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

        {loading && roleScopedTasks.length === 0 ? (
          <p className="dashboard-subtitle" style={{ marginTop: "16px" }}>
            Loading tasks...
          </p>
        ) : filteredTasks.length === 0 ? (
          <p className="dashboard-subtitle" style={{ marginTop: "16px" }}>
            {isAdmin
              ? "No matching tasks found."
              : "No tasks are assigned to your account yet."}
          </p>
        ) : viewMode === "board" ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))",
              gap: "16px",
              marginTop: "18px",
              alignItems: "start",
            }}
          >
            {KANBAN_COLUMNS.map((col) => {
              const items = groupedTasks[col.key] || [];
              const isDropTarget = dragOverColumn === col.key;

              return (
                <div
                  key={col.key}
                  onDragOver={(e) => handleDragOverColumn(e, col.key)}
                  onDragLeave={() => setDragOverColumn(null)}
                  onDrop={(e) => handleDropOnColumn(e, col.key)}
                  style={{
                    backgroundColor: isDropTarget ? "#eff6ff" : "#f8fafc",
                    border: isDropTarget
                      ? `2px dashed ${col.accent}`
                      : "1px solid #e2e8f0",
                    borderRadius: "12px",
                    padding: "12px",
                    minHeight: "340px",
                    transition: "all 0.15s ease",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "12px",
                      paddingBottom: "8px",
                      borderBottom: `2px solid ${col.accent}`,
                    }}
                  >
                    <span
                      style={{
                        fontSize: "13px",
                        fontWeight: 700,
                        color: "#0f172a",
                      }}
                    >
                      {col.label}
                    </span>
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: "999px",
                        backgroundColor: "#ffffff",
                        border: "1px solid #cbd5e1",
                        color: "#334155",
                      }}
                    >
                      {items.length}
                    </span>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {items.length === 0 ? (
                      <div
                        style={{
                          padding: "24px 12px",
                          textAlign: "center",
                          fontSize: "12px",
                          color: "#94a3b8",
                          border: "1px dashed #cbd5e1",
                          borderRadius: "8px",
                        }}
                      >
                        Drop task here
                      </div>
                    ) : (
                      items.map((task, idx) => {
                        const priorityLabel = task.priority || "Medium";
                        const pStyle =
                          PRIORITY_STYLES[priorityLabel] || PRIORITY_STYLES.Medium;
                        const projectLabel = resolveTaskProjectName(task.project);
                        const dueState = getDueState(task);
                        const isDragging = String(draggedTaskId) === String(task.id);
                        const isUpdating = updatingStatusId === task.id;

                        return (
                          <div
                            key={task.id ?? idx}
                            draggable={isAdmin && !isUpdating}
                            onDragStart={(e) => handleDragStart(e, task)}
                            onDragEnd={handleDragEnd}
                            style={{
                              backgroundColor: "#ffffff",
                              border: "1px solid #e2e8f0",
                              borderRadius: "10px",
                              padding: prefs.compactCards ? "10px" : "12px",
                              boxShadow: "0 1px 3px rgba(15, 23, 42, 0.06)",
                              opacity: isDragging || isUpdating ? 0.65 : 1,
                              cursor: isAdmin ? "grab" : "default",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: "6px",
                                flexWrap: "wrap",
                                marginBottom: "8px",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  padding: "2px 8px",
                                  borderRadius: "999px",
                                  backgroundColor: pStyle.bg,
                                  color: pStyle.color,
                                  border: `1px solid ${pStyle.border}`,
                                }}
                              >
                                {priorityLabel}
                              </span>

                              {dueState && (
                                <span
                                  style={{
                                    fontSize: "11px",
                                    fontWeight: 600,
                                    padding: "2px 8px",
                                    borderRadius: "999px",
                                    backgroundColor: dueState.bg,
                                    color: dueState.color,
                                    border: `1px solid ${dueState.border}`,
                                  }}
                                >
                                  {dueState.text}
                                </span>
                              )}
                            </div>

                            <h4
                              style={{
                                margin: "0 0 6px",
                                fontSize: "14px",
                                fontWeight: 700,
                                color: "#0f172a",
                              }}
                            >
                              {task.title || "Untitled Task"}
                            </h4>

                            <div
                              style={{
                                fontSize: "12px",
                                color: "#64748b",
                                marginBottom: "10px",
                              }}
                            >
                              <div>{projectLabel}</div>
                              <div>
                                Assignee:{" "}
                                <strong style={{ color: "#334155" }}>
                                  {task.assignee || "Unassigned"}
                                </strong>
                              </div>
                              {task.dueDate && <div>Due: {task.dueDate}</div>}
                            </div>

                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: "6px",
                                flexWrap: "wrap",
                                paddingTop: "8px",
                                borderTop: "1px solid #f1f5f9",
                              }}
                            >
                              {isAdmin ? (
                                <select
                                  value={normalizeBoardStatus(task.status)}
                                  disabled={isUpdating}
                                  onChange={(e) =>
                                    applyTaskStatus(task, e.target.value)
                                  }
                                  style={{
                                    fontSize: "11px",
                                    padding: "4px 6px",
                                    borderRadius: "6px",
                                    border: "1px solid #cbd5e1",
                                    backgroundColor: "#f8fafc",
                                    color: "#0f172a",
                                  }}
                                >
                                  <option value="Todo">Todo</option>
                                  <option value="In Progress">In Progress</option>
                                  <option value="Completed">Completed</option>
                                </select>
                              ) : (
                                <span
                                  className={`status-badge ${getStatusBadgeClass(
                                    task.status
                                  )}`}
                                >
                                  {normalizeBoardStatus(task.status)}
                                </span>
                              )}

                              {isAdmin && (
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  disabled={deletingId === task.id}
                                  onClick={() => requestDeleteTask(task)}
                                  style={{
                                    color: "#dc2626",
                                    borderColor: "#fecaca",
                                    padding: "4px 8px",
                                    fontSize: "11px",
                                  }}
                                >
                                  {deletingId === task.id ? "..." : "Delete"}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="project-list" style={{ marginTop: "16px" }}>
            {filteredTasks.map((task, idx) => {
              const priorityLabel = task.priority || "Medium";
              const pStyle =
                PRIORITY_STYLES[priorityLabel] || PRIORITY_STYLES.Medium;
              const projectLabel = resolveTaskProjectName(task.project);
              const dueState = getDueState(task);

              return (
                <div
                  key={task.id ?? idx}
                  className="project-item"
                  style={
                    prefs.compactCards ? { padding: "10px 14px" } : undefined
                  }
                >
                  <div className="project-info">
                    <h4>{task.title || "Untitled Task"}</h4>
                    <p>
                      {projectLabel} • Assignee:{" "}
                      <strong>{task.assignee || "Unassigned"}</strong>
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
                        fontSize: "12px",
                        fontWeight: 600,
                        padding: "4px 10px",
                        borderRadius: "999px",
                        backgroundColor: pStyle.bg,
                        color: pStyle.color,
                        border: `1px solid ${pStyle.border}`,
                      }}
                    >
                      {priorityLabel}
                    </span>

                    {dueState && (
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: "999px",
                          backgroundColor: dueState.bg,
                          color: dueState.color,
                          border: `1px solid ${dueState.border}`,
                        }}
                      >
                        {dueState.text}
                      </span>
                    )}

                    {isAdmin ? (
                      <button
                        type="button"
                        className={`status-badge ${getStatusBadgeClass(
                          task.status
                        )}`}
                        style={{ cursor: "pointer", border: "none" }}
                        onClick={() => handleCycleStatus(task)}
                      >
                        {normalizeBoardStatus(task.status)}
                      </button>
                    ) : (
                      <span
                        className={`status-badge ${getStatusBadgeClass(
                          task.status
                        )}`}
                      >
                        {normalizeBoardStatus(task.status)}
                      </span>
                    )}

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
            })}
          </div>
        )}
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
