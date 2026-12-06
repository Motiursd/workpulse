import React from "react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import "../styles/dashboard.css";
import "../styles/global.css";

function DashboardLayout() {
  const projects = [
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

  const stats = [
    { title: "Total Projects", value: 12 },
    { title: "Total Tasks", value: 48 },
    { title: "Completed Tasks", value: 32 },
    { title: "Pending Tasks", value: 16 },
  ];

  return (
    <div className="app-shell" style={{ display: "flex", minHeight: "100vh" }}>
      <Sidebar />

      <div className="main-area" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <Navbar />

        <main className="dashboard" style={{ flex: 1 }}>
          <div className="dashboard-heading">
            <div>
              <h1>Dashboard</h1>
              <p>Welcome back! Here is your project overview.</p>
            </div>

            <button className="create-project-btn">
              + Create Project
            </button>
          </div>

          <div className="stats-container">
            {stats.map((stat) => (
              <div className="stat-card" key={stat.title}>
                <p>{stat.title}</p>
                <h2>{stat.value}</h2>
              </div>
            ))}
          </div>

          <section className="recent-projects">
            <div className="section-heading">
              <h2>Recent Projects</h2>
              <a href="/projects">View All</a>
            </div>

            <div className="project-list">
              {projects.map((project) => (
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

                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{ width: `${project.progress}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

export default DashboardLayout;