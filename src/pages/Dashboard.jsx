import React from "react";
import { Link } from "react-router-dom";
import "../styles/dashboard.css";

const Dashboard = () => {
  const stats = [
    { label: "Total Projects", value: 12, trend: "+2 this month", color: "blue" },
    { label: "Total Tasks", value: 48, trend: "+8 this week", color: "indigo" },
    { label: "Completed Tasks", value: 32, trend: "66.7% done", color: "green" },
    { label: "Pending Tasks", value: 16, trend: "4 due soon", color: "amber" },
  ];

  const recentProjects = [
    {
      id: 1,
      name: "Website Development",
      category: "Web Development",
      status: "In Progress",
      progress: 75,
      deadline: "Dec 15, 2026",
      lead: "Motiur",
    },
    {
      id: 2,
      name: "Mobile App Design",
      category: "UI/UX Design",
      status: "In Progress",
      progress: 45,
      deadline: "Dec 22, 2026",
      lead: "Estiak",
    },
    {
      id: 3,
      name: "Database Management",
      category: "Backend & DB",
      status: "Completed",
      progress: 100,
      deadline: "Dec 01, 2026",
      lead: "Motiur",
    },
  ];

  const recentActivities = [
    { id: 1, user: "Motiur", action: "merged PR #1 into develop", time: "15 mins ago" },
    { id: 2, user: "Estiak", action: "reviewed layout & sidebar updates", time: "1 hour ago" },
    { id: 3, user: "Motiur", action: "completed Database Management milestone", time: "Yesterday" },
  ];

  return (
    <div className="dashboard-container">
      {/* Header */}
      <div className="dashboard-header">
        <div>
          <h1>Dashboard</h1>
          <p className="dashboard-subtitle">
            Welcome back! Here is an overview of your team&apos;s workspace and project progress.
          </p>
        </div>
        <div className="dashboard-actions">
          <Link to="/tasks" className="btn-secondary">
            View Tasks
          </Link>
          <Link to="/projects" className="btn-primary">
            + Create Project
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="stats-grid">
        {stats.map((item, index) => (
          <div key={index} className={`stat-card stat-${item.color}`}>
            <span className="stat-label">{item.label}</span>
            <h2 className="stat-value">{item.value}</h2>
            <span className="stat-trend">{item.trend}</span>
          </div>
        ))}
      </div>

      {/* Main Content Grid */}
      <div className="dashboard-main-grid">
        {/* Recent Projects */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Recent Projects</h3>
            <Link to="/projects" className="view-all-link">
              View All →
            </Link>
          </div>

          <div className="project-list">
            {recentProjects.map((project) => (
              <div key={project.id} className="project-item">
                <div className="project-info">
                  <h4>{project.name}</h4>
                  <p>
                    {project.category} • Lead: <strong>{project.lead}</strong> • Due {project.deadline}
                  </p>
                </div>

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
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="dashboard-card">
          <div className="card-header">
            <h3>Team Activity</h3>
            <Link to="/team" className="view-all-link">
              Team →
            </Link>
          </div>

          <div className="activity-list">
            {recentActivities.map((act) => (
              <div key={act.id} className="activity-item">
                <div className="activity-dot"></div>
                <div className="activity-content">
                  <p>
                    <strong>{act.user}</strong> {act.action}
                  </p>
                  <span>{act.time}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;