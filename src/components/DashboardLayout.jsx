import React, { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import { useToast } from "../context/ToastContext";
import "../styles/dashboard.css";
import "../styles/global.css";

function DashboardLayout({ onCreateProject, projectsData, tasksData }) {
  const navigate = useNavigate();
  const auth = useAuth();
  const app = useApp();
  const toast = useToast();

  const user = auth?.user;
  const {
    projects: contextProjects,
    tasks: contextTasks,
    loading = false,
    error = "",
    refreshAll,
  } = app || {};

  const activeProjects = useMemo(() => {
    if (Array.isArray(projectsData)) return projectsData;
    if (Array.isArray(contextProjects)) return contextProjects;
    return [];
  }, [projectsData, contextProjects]);

  const activeTasks = useMemo(() => {
    if (Array.isArray(tasksData)) return tasksData;
    if (Array.isArray(contextTasks)) return contextTasks;
    return [];
  }, [tasksData, contextTasks]);

  const stats = useMemo(() => {
    const totalProjects = activeProjects.length;
    const totalTasks = activeTasks.length;
    const completedTasks = activeTasks.filter((t) => {
      const status = String(t?.status || "").toLowerCase();
      return (
        status === "completed" ||
        status === "done" ||
        status === "shipped" ||
        Boolean(t?.completed)
      );
    }).length;
    const pendingTasks = Math.max(0, totalTasks - completedTasks);

    return [
      { title: "Total Projects", value: totalProjects },
      { title: "Total Tasks", value: totalTasks },
      { title: "Completed Tasks", value: completedTasks },
      { title: "Pending Tasks", value: pendingTasks },
    ];
  }, [activeProjects, activeTasks]);

  const recentProjects = useMemo(() => {
    if (!Array.isArray(activeProjects)) return [];
    return activeProjects.slice(0, 5).map((project, idx) => {
      const name = project?.name || project?.title || "Untitled Project";
      const category = project?.category || "General";
      const rawProgress = Number(project?.progress ?? 0);
      const progress = Number.isFinite(rawProgress)
        ? Math.max(0, Math.min(100, rawProgress))
        : 0;
      const status =
        project?.status || (progress >= 100 ? "Completed" : "In Progress");

      return {
        id: project?.id ?? idx,
        name,
        category,
        progress,
        status,
      };
    });
  }, [activeProjects]);

  const handleCreateClick = () => {
    if (typeof onCreateProject === "function") {
      onCreateProject();
      return;
    }
    if (typeof toast?.showToast === "function") {
      toast.showToast("Opening project workspace...", "info");
    } else if (typeof toast?.info === "function") {
      toast.info("Opening project workspace...");
    }
    navigate("/projects");
  };

  const firstName =
    typeof user?.name === "string" && user.name.trim()
      ? `, ${user.name.trim().split(/\s+/)[0]}`
      : "";

  return (
    <section className="dashboard" aria-label="Dashboard Overview">
      <div className="dashboard-heading">
        <div className="dashboard-heading__text">
          <h1>Dashboard</h1>
          <p className="dashboard-subtitle">
            Welcome back{firstName}! Here is your live workspace overview.
          </p>
        </div>

        <div className="dashboard-actions">
          <button
            type="button"
            className="create-project-btn"
            onClick={handleCreateClick}
          >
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
          <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{error}</span>
          {typeof refreshAll === "function" && (
            <button
              type="button"
              className="btn-secondary"
              onClick={refreshAll}
            >
              Retry
            </button>
          )}
        </div>
      )}

      <div
        className="stats-container"
        role="region"
        aria-label="Summary Statistics"
      >
        {stats.map((stat) => (
          <div className="stat-card" key={stat.title}>
            <p className="stat-card__label">{stat.title}</p>
            <h2 className="stat-card__value">
              {loading && activeProjects.length === 0 && activeTasks.length === 0
                ? "..."
                : stat.value}
            </h2>
          </div>
        ))}
      </div>

      <section className="recent-projects" aria-label="Recent Projects">
        <div className="section-heading">
          <h2>Recent Projects</h2>
          <Link to="/projects" className="view-all-link">
            View All
          </Link>
        </div>

        <div className="project-list">
          {loading && recentProjects.length === 0 ? (
            <p className="dashboard-subtitle">Loading projects...</p>
          ) : recentProjects.length === 0 ? (
            <p className="dashboard-subtitle">
              No projects yet. Click &ldquo;+ Create Project&rdquo; to get
              started.
            </p>
          ) : (
            recentProjects.map((project) => {
              const isCompleted =
                String(project.status).toLowerCase() === "completed" ||
                project.progress >= 100;

              return (
                <div className="project-item" key={project.id}>
                  <div className="project-info">
                    <h3>{project.name}</h3>
                    <p>{project.category}</p>
                  </div>

                  <div className="project-progress">
                    <div className="progress-label">
                      <span
                        className={`status-badge ${
                          isCompleted ? "status-completed" : "status-progress"
                        }`}
                      >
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
                        className={`progress-fill ${
                          isCompleted ? "fill-green" : "fill-blue"
                        }`}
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
    </section>
  );
}

export default DashboardLayout;