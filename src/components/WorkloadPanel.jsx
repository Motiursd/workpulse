import React, { useMemo, useState } from 'react';

export default function WorkloadPanel({
  allocations = [],
  summary = [],
  onAllocateWorkload,
  onUpdateAllocation,
  onDeleteAllocation,
}) {
  const [userId, setUserId] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [weekStart, setWeekStart] = useState('');
  const [allocatedHours, setAllocatedHours] = useState(8);
  const [capacityHours, setCapacityHours] = useState(40);
  const [userFilter, setUserFilter] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const visibleAllocations = useMemo(() => {
    const q = userFilter.trim().toLowerCase();
    if (!q) return allocations;
    return allocations.filter((item) =>
      String(item.userId ?? item.user_id ?? '').toLowerCase().includes(q)
    );
  }, [allocations, userFilter]);

  const computedSummary = useMemo(() => {
    if (Array.isArray(summary) && summary.length > 0) return summary;
    const map = new Map();
    for (const item of allocations) {
      const uid = item.userId ?? item.user_id ?? 'unknown';
      const wk = item.weekStart ?? item.week_start ?? 'current';
      const key = `${uid}::${wk}`;
      const hrs = Number(item.allocatedHours ?? item.allocated_hours ?? 0);
      const cap = Number(item.capacityHours ?? item.capacity_hours ?? 40);
      if (!map.has(key)) {
        map.set(key, {
          userId: uid,
          weekStart: wk,
          allocatedHours: 0,
          capacityHours: cap,
          utilizationPct: 0,
          overloaded: false,
        });
      }
      const entry = map.get(key);
      entry.allocatedHours = Number((entry.allocatedHours + hrs).toFixed(2));
      entry.capacityHours = Math.max(entry.capacityHours, cap);
      entry.utilizationPct =
        entry.capacityHours > 0
          ? Number(((entry.allocatedHours / entry.capacityHours) * 100).toFixed(1))
          : 0;
      entry.overloaded = entry.allocatedHours > entry.capacityHours;
    }
    return [...map.values()];
  }, [allocations, summary]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userId.trim() || !taskTitle.trim() || !weekStart || !onAllocateWorkload) return;
    setSubmitting(true);
    try {
      await onAllocateWorkload({
        userId: userId.trim(),
        taskTitle: taskTitle.trim(),
        weekStart,
        allocatedHours: Number(allocatedHours) || 0,
        capacityHours: Number(capacityHours) || 40,
      });
      setTaskTitle('');
      setAllocatedHours(8);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="atm-workload-panel">
      <form className="atm-workload-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          placeholder="Member ID / email"
        />
        <input
          type="text"
          value={taskTitle}
          onChange={(e) => setTaskTitle(e.target.value)}
          placeholder="Task title"
        />
        <input
          type="date"
          value={weekStart}
          onChange={(e) => setWeekStart(e.target.value)}
        />
        <input
          type="number"
          min="0"
          step="0.5"
          value={allocatedHours}
          onChange={(e) => setAllocatedHours(e.target.value)}
          placeholder="Hours"
        />
        <input
          type="number"
          min="1"
          step="1"
          value={capacityHours}
          onChange={(e) => setCapacityHours(e.target.value)}
          placeholder="Capacity"
        />
        <button type="submit" disabled={submitting}>
          Allocate
        </button>
      </form>

      <div className="atm-workload-toolbar">
        <input
          type="text"
          value={userFilter}
          onChange={(e) => setUserFilter(e.target.value)}
          placeholder="Filter by member..."
        />
      </div>

      <div className="atm-workload-summary">
        {computedSummary.map((row) => (
          <div
            key={`${row.userId}-${row.weekStart}`}
            className={`atm-summary-card ${row.overloaded ? 'is-overloaded' : ''}`}
          >
            <strong>{row.userId}</strong>
            <span>{row.weekStart}</span>
            <span>
              {row.allocatedHours}h / {row.capacityHours}h ({row.utilizationPct}%)
            </span>
            {row.overloaded && <span className="atm-badge-warn">Overloaded</span>}
          </div>
        ))}
      </div>

      <div className="atm-workload-list">
        {visibleAllocations.map((item) => {
          const id = item.id ?? item._id;
          const hrs = Number(item.allocatedHours ?? item.allocated_hours ?? 0);
          return (
            <div key={id} className="atm-workload-row">
              <div>
                <strong>{item.taskTitle ?? item.task_title}</strong>
                <div className="atm-meta">
                  <span>{item.userId ?? item.user_id}</span>
                  <span> · </span>
                  <span>{item.weekStart ?? item.week_start}</span>
                  <span> · </span>
                  <span>{hrs}h</span>
                </div>
              </div>
              <div className="atm-actions">
                {onUpdateAllocation && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAllocation(id, { allocatedHours: hrs + 2 })
                    }
                  >
                    +2h
                  </button>
                )}
                {onDeleteAllocation && (
                  <button type="button" onClick={() => onDeleteAllocation(id)}>
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
