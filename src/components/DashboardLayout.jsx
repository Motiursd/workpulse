import React, { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import "../styles/dashboard.css";
import "../styles/global.css";

const FALLBACK_PROJECTS = [
  {
    id: 1,
    name: "Website Development",
    category: "Web Development",
    progress: 75,
    status: "In Progress",
  },
  {
    id: 2,
    name: "Mobile App Design",
    category: "UI/UX Design",
    progress: 45,
    status: "In Progress",
  },
  {
    id: 3,
    name: "Database Management",
    category: "Database",
    progress: 100,
    status: "Completed",
  },
];

const DEFAULT_STATS = [
  { title: "Total Projects", value: 12 },
  { title: "Total Tasks", value: 48 },
  { title: "Completed Tasks", value: 32 },
  { title: "Pending Tasks", value: 16 },
];

function DashboardLayout({ onCreateProject, projectsData, tasksData }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const projects = useMemo(() => {
    if (Array.isArray(projectsData) && projectsData.length > 0) {
      return projectsData.map((proj, index) => {
        const rawProgress = Number(proj.progress ?? 0);
        const clampedProgress = Number.isFinite(rawProgress)
          ? Math.max(0, Math.min(100, rawProgress))
          : 0;
        return {
          id: proj.id ?? index + 1,
          name: proj.name || "Untitled Project",
          category: proj.category || "General",
          progress: clampedProgress,
          status:
            proj.status ||
            (clampedProgress >= 100 ? "Completed" : "In Progress"),
        };
      });
    }
    return FALLBACK_PROJECTS;
  }, [projectsData]);

  const stats = useMemo(() => {
    const hasCustomProjects =
      Array.isArray(projectsData) && projectsData.length > 0;
    const hasCustomTasks = Array.isArray(tasksData);

    if (!hasCustomProjects && !hasCustomTasks) {
      return DEFAULT_STATS;
    }

    const totalProjects = hasCustomProjects
      ? projectsData.length
      : projects.length;

    if (!hasCustomTasks) {
      const completedProjects = projects.filter(
        (p) => p.status === "Completed" || p.progress >= 100
      ).length;
      return [
        { title: "Total Projects", value: totalProjects },
        { title: "Total Tasks", value: totalProjects * 4 },
        { title: "Completed Tasks", value: completedProjects * 4 },
        {
          title: "Pending Tasks",
          value: Math.max(0, (totalProjects - completedProjects) * 4),
        },
      ];
    }

    const completedTasks = tasksData.filter(
      (t) =>
        String(t.status || "").toLowerCase() === "completed" ||
        Boolean(t.completed)
    ).length;
    const totalTasks = tasksData.length;
    const pendingTasks = Math.max(0, totalTasks - completedTasks);

    return [
      { title: "Total Projects", value: totalProjects },
      { title: "Total Tasks", value: totalTasks },
      { title: "Completed Tasks", value: completedTasks },
      { title: "Pending Tasks", value: pendingTasks },
    ];
  }, [projectsData, tasksData, projects]);

  const handleCreateClick = () => {
    if (typeof onCreateProject === "function") {
      onCreateProject();
      return;
    }
    showToast("Opening project workspace...", "info");
    navigate("/projects");
  };

  const greetingName = user?.name ? `, ${user.name.split(" ")[0]}` : "";

  return (
    <main className="dashboard" aria-label="Dashboard Overview">
      <div className="dashboard-heading">
        <div className="dashboard-heading__text">
          <h1>Dashboard</h1>
          <p>Welcome back{greetingName}! Here is your project overview.</p>
        </div>

        <button
          type="button"
          className="create-project-btn"
          onClick={handleCreateClick}
        >
          + Create Project
        </button>
      </div>

      <div
        className="stats-container"
        role="region"
        aria-label="Summary Statistics"
      >
        {stats.map((stat) => (
          <div className="stat-card" key={stat.title}>
            <p className="stat-card__label">{stat.title}</p>
            <h2 className="stat-card__value">{stat.value}</h2>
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
          {projects.slice(0, 5).map((project) => (
            <div className="project-item" key={project.id}>
              <div className="project-info">
                <h3>{project.name}</h3>
                <p>{project.category}</p>
              </div>

              <div className="project-progress">
                <div className="progress-label">
                  <span>{project.status}</span>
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
                    className="progress-fill"
                    style={{ width: `${project.progress}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

export default DashboardLayout;