import React, { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import "../styles/dashboard.css";
import "../styles/global.css";

function DashboardLayout() {
  const navigate = useNavigate();
  const { projects, tasks, loading, error, refreshAll } = useApp();

  const stats = useMemo(() => {
    const safeProjects = Array.isArray(projects) ? projects : [];
    const safeTasks = Array.isArray(tasks) ? tasks : [];

    const totalProjects = safeProjects.length;
    const totalTasks = safeTasks.length;
    const completedTasks = safeTasks.filter((t) => {
      const status = String(t?.status || "").toLowerCase();
      return status === "completed" || status === "done" || Boolean(t?.completed);
    }).length;
    const pendingTasks = Math.max(0, totalTasks - completedTasks);

    return [
      { title: "Total Projects", value: totalProjects },
      { title: "Total Tasks", value: totalTasks },
      { title: "Completed Tasks", value: completedTasks },
      { title: "Pending Tasks", value: pendingTasks },
    ];
  }, [projects, tasks]);

  const recentProjects = useMemo(() => {
    if (!Array.isArray(projects)) return [];
    return projects.slice(0, 4);
  }, [projects]);

  return (
    <main className="dashboard" style={{ flex: 1, padding: "24px" }}>
      <div className="dashboard-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Welcome back! Here is your live workspace overview.</p>
        </div>

        <button
          type="button"
          className="create-project-btn"
          onClick={() => navigate("/projects")}
        >
          + Create Project
        </button>
      </div>

      {error && (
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
          <span>{error}</span>
          <button type="button" className="btn-secondary" onClick={refreshAll}>
            Retry
          </button>
        </div>
      )}

      <div className="stats-container">
        {stats.map((stat) => (
          <div className="stat-card" key={stat.title}>
            <p>{stat.title}</p>
            <h2>{loading ? "..." : stat.value}</h2>
          </div>
        ))}
      </div>

      <section className="recent-projects">
        <div className="section-heading">
          <h2>Recent Projects</h2>
          <Link to="/projects">View All</Link>
        </div>

        <div className="project-list">
          {loading && recentProjects.length === 0 ? (
            <p className="dashboard-subtitle">Loading projects...</p>
          ) : recentProjects.length === 0 ? (
            <p className="dashboard-subtitle">
              No projects yet. Click "+ Create Project" to get started.
            </p>
          ) : (
            recentProjects.map((project, idx) => {
              const name = project.name || project.title || "Untitled Project";
              const category = project.category || "General";
              const rawProgress = Number(project.progress ?? 0);
              const progress = Number.isNaN(rawProgress)
                ? 0
                : Math.max(0, Math.min(100, rawProgress));
              const status =
                project.status || (progress === 100 ? "Completed" : "In Progress");

              return (
                <div className="project-item" key={project.id ?? idx}>
                  <div className="project-info">
                    <h3>{name}</h3>
                    <p>{category}</p>
                  </div>

                  <div className="project-progress">
                    <div className="progress-label">
                      <span>{status}</span>
                      <span>{progress}%</span>
                    </div>

                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{ width: `${progress}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </main>
  );
}

export default DashboardLayout;