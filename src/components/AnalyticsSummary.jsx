import React, { useMemo } from 'react';
import { useApp } from '../context/AppContext';

function isDoneStatus(status) {
  const value = String(status || '').toLowerCase();
  return value === 'done' || value === 'completed';
}

function isInProgressStatus(status) {
  const value = String(status || '').toLowerCase();
  return value === 'in-progress' || value === 'in progress' || value === 'doing';
}

export default function AnalyticsSummary({ projects: propProjects, tasks: propTasks }) {
  const { projects: contextProjects, tasks: contextTasks } = useApp();
  const projects = propProjects ?? contextProjects ?? [];
  const tasks = propTasks ?? contextTasks ?? [];

  const stats = useMemo(() => {
    const totalProjects = projects.length;
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => isDoneStatus(t.status)).length;
    const activeTasks = tasks.filter((t) => isInProgressStatus(t.status)).length;
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return [
      { label: 'Total Projects', value: totalProjects, accent: '#2563eb' },
      { label: 'Total Tasks', value: totalTasks, accent: '#7c3aed' },
      { label: 'In Progress', value: activeTasks, accent: '#d97706' },
      { label: 'Completion Rate', value: `${completionRate}%`, accent: '#16a34a' },
    ];
  }, [projects, tasks]);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '14px',
        marginBottom: '20px',
      }}
    >
      {stats.map((item) => (
        <div
          key={item.label}
          style={{
            padding: '16px',
            borderRadius: '12px',
            backgroundColor: 'var(--bg-surface, #ffffff)',
            border: '1px solid var(--border-subtle, #e2e8f0)',
            borderLeft: `4px solid ${item.accent}`,
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-muted, #475569)' }}>
            {item.label}
          </div>
          <div style={{ fontSize: '24px', fontWeight: 700, marginTop: '6px' }}>
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
}