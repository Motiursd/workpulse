import React, { useState } from "react";
import "../styles/dashboard.css";

const initialTasks = [
  {
    id: 1,
    title: "Design responsive sidebar & top navbar",
    project: "Website Development",
    assignee: "Motiur",
    priority: "High",
    status: "Completed",
    dueDate: "2026-12-06",
  },
  {
    id: 2,
    title: "Implement project CRUD & filter state",
    project: "Website Development",
    assignee: "Motiur",
    priority: "High",
    status: "In Progress",
    dueDate: "2026-12-10",
  },
  {
    id: 3,
    title: "Create wireframes for mobile task cards",
    project: "Mobile App Design",
    assignee: "Estiak",
    priority: "Medium",
    status: "Todo",
    dueDate: "2026-12-14",
  },
  {
    id: 4,
    title: "Define schema for projects and tasks",
    project: "Database Management",
    assignee: "Motiur",
    priority: "Low",
    status: "Completed",
    dueDate: "2026-12-01",
  },
];

const emptyTaskForm = {
  title: "",
  project: "Website Development",
  assignee: "Motiur",
  priority: "Medium",
  status: "Todo",
  dueDate: "2026-12-18",
};

const statusOrder = ["Todo", "In Progress", "Completed"];

const Tasks = () => {
  const [tasks, setTasks] = useState(initialTasks);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState(emptyTaskForm);

  const handleCreateTask = (e) => {
    e.preventDefault();
    if (!formData.title.trim()) return;

    const newTask = {
      id: Date.now(),
      ...formData,
      title: formData.title.trim(),
    };

    setTasks((prev) => [newTask, ...prev]);
    setFormData(emptyTaskForm);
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

  const handleDeleteTask = (id) => {
    setTasks((prev) => prev.filter((task) => task.id !== id));
  };

  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      task.project.toLowerCase().includes(searchTerm.toLowerCase()) ||
      task.assignee.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === "All" || task.status === statusFilter;

    const matchesPriority =
      priorityFilter === "All" || task.priority === priorityFilter;

    return matchesSearch && matchesStatus && matchesPriority;
  });

  const getStatusBadgeClass = (status) => {
    if (status === "Completed") return "status-completed";
    if (status === "In Progress") return "status-progress";
    return "";
  };

  return (
    <div className="dashboard-container">
      {/* Header */}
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
            onClick={() => setShowForm((prev) => !prev)}
          >
            {showForm ? "Close Form" : "+ Add Task"}
          </button>
        </div>
      </div>

      {/* Create Task Form */}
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

            <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button type="submit" className="btn-primary">
                Save Task
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter & Task List Card */}
      <div className="dashboard-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "16px",
          }}
        >
          <input
            type="text"
            placeholder="Search task, project, or assignee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              padding: "9px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              minWidth: "250px",
            }}
          />

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {["All", "Todo", "In Progress", "Completed"].map((status) => (
              <button
                key={status}
                type="button"
                className={statusFilter === status ? "btn-primary" : "btn-secondary"}
                onClick={() => setStatusFilter(status)}
              >
                {status}
              </button>
            ))}
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            style={{
              padding: "9px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
            }}
          >
            <option value="All">All Priorities</option>
            <option value="High">High Priority</option>
            <option value="Medium">Medium Priority</option>
            <option value="Low">Low Priority</option>
          </select>
        </div>

        <div className="project-list">
          {filteredTasks.length === 0 ? (
            <p className="dashboard-subtitle">No tasks match the current filters.</p>
          ) : (
            filteredTasks.map((task) => (
              <div key={task.id} className="project-item">
                <div className="project-info">
                  <h4>{task.title}</h4>
                  <p>
                    Project: <strong>{task.project}</strong> • Assignee:{" "}
                    <strong>{task.assignee}</strong> • Priority: <strong>{task.priority}</strong> •
                    Due {task.dueDate}
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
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
                    onClick={() => handleDeleteTask(task.id)}
                    style={{ color: "#dc2626", borderColor: "#fecaca" }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default Tasks;