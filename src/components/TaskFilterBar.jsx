import React from 'react';

export default function TaskFilterBar({
  searchQuery = '',
  onSearchChange,
  statusFilter = 'all',
  onStatusChange,
  priorityFilter = 'all',
  onPriorityChange,
  sortBy = 'newest',
  onSortChange,
  onReset,
}) {
  const normalizedStatus = String(statusFilter || 'all').toLowerCase();
  const normalizedPriority = String(priorityFilter || 'all').toLowerCase();

  const hasActiveFilters =
    Boolean(searchQuery?.trim()) ||
    normalizedStatus !== 'all' ||
    normalizedPriority !== 'all' ||
    sortBy !== 'newest';

  const controlStyle = {
    padding: '8px 12px',
    borderRadius: '8px',
    border: '1px solid var(--border-subtle, #cbd5e1)',
    backgroundColor: 'var(--bg-surface, #ffffff)',
    color: 'var(--text-primary, #0f172a)',
    fontSize: '13px',
  };

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '10px',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 14px',
        borderRadius: '12px',
        backgroundColor: 'var(--bg-surface, #ffffff)',
        border: '1px solid var(--border-subtle, #e2e8f0)',
        marginBottom: '16px',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          flex: 1,
          minWidth: '240px',
        }}
      >
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange && onSearchChange(e.target.value)}
          placeholder="Search tasks by title, project, or assignee..."
          aria-label="Search tasks"
          style={{ ...controlStyle, flex: '1 1 220px' }}
        />

        <select
          value={normalizedStatus}
          onChange={(e) => onStatusChange && onStatusChange(e.target.value)}
          aria-label="Filter by status"
          style={controlStyle}
        >
          <option value="all">All Statuses</option>
          <option value="todo">To Do</option>
          <option value="in-progress">In Progress</option>
          <option value="done">Done</option>
        </select>

        <select
          value={normalizedPriority}
          onChange={(e) => onPriorityChange && onPriorityChange(e.target.value)}
          aria-label="Filter by priority"
          style={controlStyle}
        >
          <option value="all">All Priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => onSortChange && onSortChange(e.target.value)}
          aria-label="Sort tasks"
          style={controlStyle}
        >
          <option value="newest">Sort: Newest First</option>
          <option value="priority">Sort: Priority (High → Low)</option>
          <option value="title">Sort: Title (A → Z)</option>
        </select>
      </div>

      {hasActiveFilters && onReset && (
        <button
          type="button"
          onClick={onReset}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            color: '#dc2626',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Reset
        </button>
      )}
    </div>
  );
}