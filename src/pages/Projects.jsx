import React, { useState } from "react";
import "../styles/dashboard.css";

const initialProjects = [
  {
    id: 1,
    name: "Website Development",
    category: "Web Development",
    status: "In Progress",
    progress: 75,
    deadline: "2026-12-15",
    lead: "Motiur",
  },
  {
    id: 2,
    name: "Mobile App Design",
    category: "UI/UX Design",
    status: "In Progress",
    progress: 45,
    deadline: "2026-12-22",
    lead: "Estiak",
  },
  {
    id: 3,
    name: "Database Management",
    category: "Backend & DB",
    status: "Completed",
    progress: 100,
    deadline: "2026-12-01",
    lead: "Motiur",
  },
];

const emptyForm = {
  name: "",
  category: "Web Development",
  status: "In Progress",
  progress: 0,
  deadline: "2026-12-25",
  lead: "Motiur",
};

const Projects = () => {
  const [projects, setProjects] = useState(initialProjects);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(emptyForm);

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormData(emptyForm);
    setShowForm(true);
  };

  const handleOpenEdit = (project) => {
    setEditingId(project.id);
    setFormData({
      name: project.name,
      category: project.category,
      status: project.status,
      progress: project.progress,
      deadline: project.deadline,
      lead: project.lead,
    });
    setShowForm(true);
  };

  const handleDelete = (id) => {
    setProjects((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    const normalizedProgress =
      formData.status === "Completed"
        ? 100
        : Math.max(0, Math.min(100, Number(formData.progress) || 0));

    if (editingId !== null) {
      setProjects((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? { ...item, ...formData, progress: normalizedProgress }
            : item
        )
      );
    } else {
      const newProject = {
        id: Date.now(),
        ...formData,
        progress: normalizedProgress,
      };
      setProjects((prev) => [newProject, ...prev]);
    }

    setShowForm(false);
    setEditingId(null);
    setFormData(emptyForm);
  };

  const filteredProjects = projects.filter((project) => {
    const matchesSearch =
      project.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      project.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
      project.lead.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === "All" || project.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="dashboard-container">
      {/* Header */}
      <div className="dashboard-header">
        <div>
          <h1>Projects</h1>
          <p className="dashboard-subtitle">
            Create, update, filter, and track team projects across milestones.
          </p>
        </div>
        <div className="dashboard-actions">
          <button type="button" className="btn-primary" onClick={handleOpenCreate}>
            + New Project
          </button>
        </div>
      </div>

      {/* Create / Edit Form Card */}
      {showForm && (
        <div className="dashboard-card" style={{ marginBottom: "20px" }}>
          <div className="card-header">
            <h3>{editingId !== null ? "Edit Project" : "Create New Project"}</h3>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: "14px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Project Name</label>
              <input
                type="text"
                required
                placeholder="e.g., API Integration"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Category</label>
              <input
                type="text"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              >
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Progress (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={formData.progress}
                onChange={(e) => setFormData({ ...formData, progress: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Deadline</label>
              <input
                type="date"
                value={formData.deadline}
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600 }}>Project Lead</label>
              <input
                type="text"
                value={formData.lead}
                onChange={(e) => setFormData({ ...formData, lead: e.target.value })}
                style={{ padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
              />
            </div>

            <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button type="submit" className="btn-primary">
                {editingId !== null ? "Save Changes" : "Create Project"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search & Filter Bar */}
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
            placeholder="Search by project, category, or lead..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              padding: "9px 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              minWidth: "260px",
            }}
          />

          <div style={{ display: "flex", gap: "8px" }}>
            {["All", "In Progress", "Completed"].map((status) => (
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
        </div>

        {/* Projects List */}
        <div className="project-list">
          {filteredProjects.length === 0 ? (
            <p className="dashboard-subtitle">No matching projects found.</p>
          ) : (
            filteredProjects.map((project) => (
              <div key={project.id} className="project-item">
                <div className="project-info">
                  <h4>{project.name}</h4>
                  <p>
                    {project.category} • Lead: <strong>{project.lead}</strong> • Due {project.deadline}
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
                  <div className="project-progress-box">
                    <div className="progress-meta">
                      <span
                        className={`status-badge ${
                          project.status === "Completed" ? "status-completed" : "status-progress"
                        }`}
                      >
                        {project.status}
                      </span>
                      <span className="progress-percent">{project.progress}%</span>
                    </div>
                    <div className="progress-bar-bg">
                      <div
                        className={`progress-bar-fill ${
                          project.status === "Completed" ? "fill-green" : "fill-blue"
                        }`}
                        style={{ width: `${project.progress}%` }}
                      ></div>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleOpenEdit(project)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleDelete(project.id)}
                      style={{ color: "#dc2626", borderColor: "#fecaca" }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default Projects;