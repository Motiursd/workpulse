import React, { useEffect, useMemo, useState } from "react";
import "../styles/dashboard.css";
import TaskFilterBar from "../components/TaskFilterBar";
import ConfirmDialog from "../components/ConfirmDialog";

const TASKS_STORAGE_KEY = "workpulse_tasks_v1";
const SETTINGS_STORAGE_KEY = "workpulse_workspace_settings_v1";

const initialTasks = [
  {
    id: 1,
    title: "Design responsive sidebar & top navbar",
    project: "Website Development",
    assignee: "Motiur Rahman",
    priority: "High",
    status: "Completed",
    dueDate: "2026-12-06",
  },
  {
    id: 2,
    title: "Implement project CRUD & filter state",
    project: "Website Development",
    assignee: "Motiur Rahman",
    priority: "High",
    status: "In Progress",
    dueDate: "2026-12-10",
  },
  {
    id: 3,
    title: "Create wireframes for mobile task cards",
    project: "Mobile App Design",
    assignee: "Estiak Ahmed",
    priority: "Medium",
    status: "Todo",
    dueDate: "2026-12-14",
  },
  {
    id: 4,
    title: "Define schema for projects and tasks",
    project: "Database Management",
    assignee: "Motiur Rahman",
    priority: "Low",
    status: "Completed",
    dueDate: "2026-12-01",
  },
];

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

function loadInitialTasks() {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return initialTasks;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : initialTasks;
  } catch {
    return initialTasks;
  }
}

const buildEmptyTaskForm = (defaultPriority = "Medium") => ({
  title: "",
  project: "Website Development",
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
  const prefs = getWorkspacePrefs();

  const [tasks, setTasks] = useState(loadInitialTasks);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [showForm, setShowForm] = useState(false);
  const [pendingDeleteTask, setPendingDeleteTask] = useState(null);
  const [formData, setFormData] = useState(() =>
    buildEmptyTaskForm(prefs.defaultPriority)
  );

  useEffect(() => {
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }, [tasks]);

  const handleToggleForm = () => {
    setShowForm((prev) => {
      const next = !prev;
      if (next) {
        const latestPrefs = getWorkspacePrefs();
        setFormData(buildEmptyTaskForm(latestPrefs.defaultPriority));
      }
      return next;
    });
  };

  const handleCreateTask = (e) => {
    e.preventDefault();
    if (!formData.title.trim()) return;

    const newTask = {
      id: Date.now(),
      ...formData,
      title: formData.title.trim(),
      project: formData.project.trim() || "General",
      assignee: formData.assignee.trim() || "Unassigned",
    };

    setTasks((prev) => [newTask, ...prev]);
    setFormData(buildEmptyTaskForm(getWorkspacePrefs().defaultPriority));
    setShowForm(false);
  };

  const handleCycleStatus = (id) => {
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task;
        const currentIndex = statusOrder.indexOf(task.status);
        const nextStatus = statusOrder[(currentIndex + 1) % statusOrder.length];
        return { ...task, status: nextStatus };
      })
    );
  };

  const requestDeleteTask = (task) => {
    if (!task) return;
    setPendingDeleteTask(task);
  };

  const handleConfirmDeleteTask = () => {
    if (!pendingDeleteTask) return;
    const targetId = pendingDeleteTask.id;
    setTasks((prev) => prev.filter((item) => item.id !== targetId));
    setPendingDeleteTask(null);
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

    const list = tasks.filter((task) => {
      const matchesSearch =
        !q ||
        (task.title || "").toLowerCase().includes(q) ||
        (task.project || "").toLowerCase().includes(q) ||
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
  }, [tasks, searchTerm, statusFilter, priorityFilter, sortBy]);

  const stats = {
    total: tasks.length,
    todo: tasks.filter((t) => String(t.status).toLowerCase() === "todo").length,
    inProgress: tasks.filter(
      (t) => String(t.status).toLowerCase() === "in progress"
    ).length,
    completed: tasks.filter(
      (t) => String(t.status).toLowerCase() === "completed"
    ).length,
  };

  const getStatusBadgeClass = (status) => {
    if (status === "Completed") return "status-completed";
    if (status === "In Progress") return "status-progress";
    return "";
  };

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
            {stats.total}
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
            {stats.todo}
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
            {stats.inProgress}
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
            {stats.completed}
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
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Task Title</label>
              <input
                type="text"
                required
                placeholder="e.g., Build login form validation"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Project</label>
              <input
                type="text"
                value={formData.project}
                onChange={(e) => setFormData({ ...formData, project: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Assignee</label>
              <input
                type="text"
                value={formData.assignee}
                onChange={(e) => setFormData({ ...formData, assignee: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Priority</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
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
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              >
                <option value="Todo">Todo</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Due Date</label>
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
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
              <button type="submit" className="btn-primary">
                Save Task
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="dashboard-card">
        <TaskFilterBar
          searchQuery={searchTerm}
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
          {filteredTasks.length === 0 ? (
            <p className="dashboard-subtitle">No tasks match the current filters.</p>
          ) : (
            filteredTasks.map((task) => {
              const pStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.Medium;
              return (
                <div
                  key={task.id}
                  className="project-item"
                  style={prefs.compactCards ? { padding: "10px 14px" } : undefined}
                >
                  <div className="project-info">
                    <h4>{task.title}</h4>
                    <p>
                      Project: <strong>{task.project || "General"}</strong> • Assignee:{" "}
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
                        padding: "3px 9px",
                        borderRadius: "999px",
                        fontSize: "11px",
                        fontWeight: 600,
                        backgroundColor: pStyle.bg,
                        color: pStyle.color,
                        border: `1px solid ${pStyle.border}`,
                      }}
                    >
                      {task.priority || "Medium"}
                    </span>

                    <span
                      className={`status-badge ${getStatusBadgeClass(task.status)}`}
                      style={{
                        background: task.status === "Todo" ? "#f1f5f9" : undefined,
                        color: task.status === "Todo" ? "#475569" : undefined,
                      }}
                    >
                      {task.status}
                    </span>

                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleCycleStatus(task.id)}
                    >
                      Next Status
                    </button>

                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => requestDeleteTask(task)}
                      style={{ color: "#dc2626", borderColor: "#fecaca" }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteTask)}
        title="Delete Task"
        message={`Delete task "${pendingDeleteTask?.title || "this task"}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        danger={true}
        onConfirm={handleConfirmDeleteTask}
        onCancel={() => setPendingDeleteTask(null)}
      />
    </div>
  );
};

export default Tasks;