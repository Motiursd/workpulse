import React, { useMemo, useState } from "react";
import "../styles/dashboard.css";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import ConfirmDialog from "../components/ConfirmDialog";

const ADMIN_EMAIL = "motiur0883@gmail.com";

function checkIsAdmin(user) {
  const role = String(user?.role || "").trim().toLowerCase();
  const email = String(user?.email || "").trim().toLowerCase();
  return role === "admin" || email === ADMIN_EMAIL;
}

function matchesCurrentUser(project, user) {
  const email = String(user?.email || "").trim().toLowerCase();
  const name = String(user?.name || "").trim().toLowerCase();
  const itemEmail = String(project?.userEmail || project?.email || "")
    .trim()
    .toLowerCase();
  const itemLead = String(project?.lead || project?.assignee || "")
    .trim()
    .toLowerCase();

  if (email && itemEmail && itemEmail === email) return true;
  if (name && itemLead && itemLead === name) return true;
  return false;
}

const emptyForm = {
  name: "",
  category: "Web Development",
  status: "In Progress",
  progress: 0,
  deadline: "2026-12-25",
  lead: "Motiur Rahman",
};

const Projects = () => {
  const auth = useAuth();
  const currentUser = auth?.user;
  const isAdmin = checkIsAdmin(currentUser);

  const {
    projects,
    loading,
    error,
    refreshAll,
    addProject,
    updateProject,
    deleteProject,
  } = useApp();
  const { showToast } = useToast();

  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [pendingDeleteProject, setPendingDeleteProject] = useState(null);
  const [localError, setLocalError] = useState(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(emptyForm);

  const displayError = localError || error;

  const handleOpenCreate = () => {
    if (!isAdmin) {
      showToast("Only Admin can create projects.", "error");
      return;
    }
    setLocalError(null);
    setEditingId(null);
    setFormData({
      ...emptyForm,
      lead: currentUser?.name || emptyForm.lead,
    });
    setShowForm(true);
  };

  const handleOpenEdit = (project) => {
    if (!isAdmin) {
      showToast("Only Admin can edit projects.", "error");
      return;
    }
    setLocalError(null);
    setEditingId(project.id);
    setFormData({
      name: project.name || project.title || "",
      category: project.category || "Web Development",
      status: project.status || "In Progress",
      progress: Number.isNaN(Number(project.progress))
        ? 0
        : Number(project.progress),
      deadline: project.deadline || project.dueDate || "2026-12-25",
      lead: project.lead || project.assignee || "Motiur Rahman",
    });
    setShowForm(true);
  };

  const requestDelete = (project) => {
    if (!isAdmin) {
      showToast("Only Admin can delete projects.", "error");
      return;
    }
    if (!project || deletingId !== null) return;
    setPendingDeleteProject(project);
  };

  const handleConfirmDelete = async () => {
    if (!isAdmin) {
      showToast("Only Admin can delete projects.", "error");
      setPendingDeleteProject(null);
      return;
    }

    const target = pendingDeleteProject;
    if (!target || deletingId !== null) return;

    setLocalError(null);
    setDeletingId(target.id);
    try {
      await deleteProject(target.id);
      if (editingId === target.id) {
        setShowForm(false);
        setEditingId(null);
      }
      setPendingDeleteProject(null);
      showToast("Project deleted.", "info");
    } catch (err) {
      const msg = err?.message || "Failed to delete project.";
      setLocalError(msg);
      showToast(msg, "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast("Only Admin can save projects.", "error");
      return;
    }
    if (!formData.name.trim() || submitting) return;

    const rawProgress = Number(formData.progress);
    const clampedProgress = Number.isNaN(rawProgress)
      ? 0
      : Math.max(0, Math.min(100, rawProgress));
    const normalizedProgress =
      formData.status === "Completed" ? 100 : clampedProgress;

    const payload = {
      ...formData,
      name: formData.name.trim(),
      category: formData.category.trim() || "General",
      lead: formData.lead.trim() || "Unassigned",
      progress: normalizedProgress,
    };

    setSubmitting(true);
    setLocalError(null);

    try {
      if (editingId !== null) {
        await updateProject(editingId, payload);
        showToast("Project updated.", "info");
      } else {
        await addProject(payload);
        showToast("Project created.", "info");
      }

      setShowForm(false);
      setEditingId(null);
      setFormData(emptyForm);
    } catch (err) {
      const msg = err?.message || "Failed to save project.";
      setLocalError(msg);
      showToast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const safeProjects = Array.isArray(projects) ? projects : [];
  const roleScopedProjects = useMemo(() => {
    if (isAdmin) return safeProjects;
    return safeProjects.filter((project) =>
      matchesCurrentUser(project, currentUser)
    );
  }, [safeProjects, isAdmin, currentUser]);

  const filteredProjects = roleScopedProjects.filter((project) => {
    if (!project) return false;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (project.name || project.title || "").toLowerCase().includes(q) ||
      (project.category || "").toLowerCase().includes(q) ||
      (project.lead || project.assignee || "").toLowerCase().includes(q);

    const matchesStatus =
      statusFilter === "All" || project.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <div>
          <h1>{isAdmin ? "Projects" : "My Projects"}</h1>
          <p className="dashboard-subtitle">
            {isAdmin
              ? "Create, update, filter, and track team projects across milestones."
              : "Live view of projects assigned to your account."}
          </p>
        </div>
        <div className="dashboard-actions">
          {isAdmin && (
            <button
              type="button"
              className="btn-primary"
              onClick={handleOpenCreate}
            >
              + New Project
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

      {isAdmin && showForm && (
        <div className="dashboard-card" style={{ marginBottom: "20px" }}>
          <div className="card-header">
            <h3>{editingId !== null ? "Edit Project" : "Create New Project"}</h3>
            <button
              type="button"
              className="btn-secondary"
              disabled={submitting}
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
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
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting
                  ? "Saving..."
                  : editingId !== null
                  ? "Save Changes"
                  : "Create Project"}
              </button>
            </div>
          </form>
        </div>
      )}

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

        <div className="project-list">
          {loading && roleScopedProjects.length === 0 ? (
            <p className="dashboard-subtitle">Loading projects...</p>
          ) : filteredProjects.length === 0 ? (
            <p className="dashboard-subtitle">
              {isAdmin
                ? "No matching projects found."
                : "No projects are assigned to your account yet."}
            </p>
          ) : (
            filteredProjects.map((project, idx) => {
              const displayName = project.name || project.title || "Untitled Project";
              const displayCategory = project.category || "General";
              const displayLead = project.lead || project.assignee || "Unassigned";
              const displayDeadline = project.deadline || project.dueDate || "";
              const rawPct = Number(project.progress ?? 0);
              const displayProgress = Number.isNaN(rawPct)
                ? 0
                : Math.max(0, Math.min(100, rawPct));
              const isCompleted =
                project.status === "Completed" || displayProgress === 100;
              const statusLabel =
                project.status || (isCompleted ? "Completed" : "In Progress");

              return (
                <div key={project.id ?? idx} className="project-item">
                  <div className="project-info">
                    <h4>{displayName}</h4>
                    <p>
                      {displayCategory} • Lead: <strong>{displayLead}</strong>
                      {displayDeadline ? ` • Due ${displayDeadline}` : ""}
                    </p>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "16px",
                      flexWrap: "wrap",
                    }}
                  >
                    <div className="project-progress-box">
                      <div className="progress-meta">
                        <span
                          className={`status-badge ${
                            isCompleted ? "status-completed" : "status-progress"
                          }`}
                        >
                          {statusLabel}
                        </span>
                        <span className="progress-percent">{displayProgress}%</span>
                      </div>
                      <div className="progress-bar-bg">
                        <div
                          className={`progress-bar-fill ${
                            isCompleted ? "fill-green" : "fill-blue"
                          }`}
                          style={{ width: `${displayProgress}%` }}
                        ></div>
                      </div>
                    </div>

                    {isAdmin && (
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={deletingId === project.id}
                          onClick={() => handleOpenEdit(project)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={deletingId === project.id}
                          onClick={() => requestDelete(project)}
                          style={{ color: "#dc2626", borderColor: "#fecaca" }}
                        >
                          {deletingId === project.id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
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
          isOpen={Boolean(pendingDeleteProject)}
          title="Delete Project"
          message={`Delete "${
            pendingDeleteProject?.name || pendingDeleteProject?.title || "this project"
          }"? This action cannot be undone.`}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          danger={true}
          loading={deletingId !== null}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            if (deletingId === null) setPendingDeleteProject(null);
          }}
        />
      )}
    </div>
  );
};

export default Projects;
