import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';

function Dashboard() {
  const { user, isAuthenticated, logout } = useAuth();
  const { projects, tasks, team, searchQuery, setSearchQuery } = useApp();

  const filteredProjects = projects.filter((project) =>
    project.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const completedTasksCount = tasks.filter(
    (task) => task.status?.toLowerCase() === 'done' || task.status?.toLowerCase() === 'shipped'
  ).length;

  return (
    <div style={{ padding: '20px' }}>
      {/* Header / Welcome Section */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '20px',
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>WorkPulse Dashboard</h1>
          <p style={{ margin: '4px 0 0' }}>
            {isAuthenticated
              ? `Welcome back, ${user.name} (${user.role || 'Member'})`
              : 'Welcome to WorkPulse — sign in to manage your workspace'}
          </p>
        </div>

        {isAuthenticated && (
          <button
            type="button"
            onClick={logout}
            style={{
              padding: '8px 14px',
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            Logout
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          marginBottom: '24px',
        }}
      >
        <div style={{ padding: '14px', border: '1px solid #ddd', borderRadius: '8px' }}>
          <small>Total Projects</small>
          <h2 style={{ margin: '6px 0 0' }}>{projects.length}</h2>
        </div>

        <div style={{ padding: '14px', border: '1px solid #ddd', borderRadius: '8px' }}>
          <small>Completed Tasks</small>
          <h2 style={{ margin: '6px 0 0' }}>
            {completedTasksCount} / {tasks.length}
          </h2>
        </div>

        <div style={{ padding: '14px', border: '1px solid #ddd', borderRadius: '8px' }}>
          <small>Team Members</small>
          <h2 style={{ margin: '6px 0 0' }}>{team.length}</h2>
        </div>
      </div>

      {/* Search Filter */}
      <div style={{ marginBottom: '20px' }}>
        <input
          type="text"
          placeholder="Search projects..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            padding: '8px 12px',
            width: '100%',
            maxWidth: '320px',
            borderRadius: '6px',
            border: '1px solid #ccc',
          }}
        />
      </div>

      {/* Projects List */}
      <div>
        <h3>Projects</h3>
        {filteredProjects.length === 0 ? (
          <p>No matching projects found.</p>
        ) : (
          <ul>
            {filteredProjects.map((project) => (
              <li key={project.id} style={{ marginBottom: '8px' }}>
                <strong>{project.name}</strong> — {project.category} ({project.progress}% ·{' '}
                {project.status})
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default Dashboard;