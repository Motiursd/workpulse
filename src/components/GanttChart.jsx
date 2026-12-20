import React, { useMemo, useState } from 'react';

const MS_PER_DAY = 86400000;

function toDayStart(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function toInputDate(ms) {
  if (ms === null || ms === undefined) return '';
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function GanttChart({ tasks = [], onUpdateDates }) {
  const [zoom, setZoom] = useState('week');
  const [savingId, setSavingId] = useState(null);

  const dayWidth = zoom === 'day' ? 40 : zoom === 'month' ? 12 : 24;
  const nowDay = toDayStart(Date.now());

  const { items, minDay, totalDays } = useMemo(() => {
    const normalized = tasks.map((task, idx) => {
      const start =
        toDayStart(task.startDate ?? task.start_date) ??
        toDayStart(task.dueDate ?? task.due_date) ??
        nowDay + idx * MS_PER_DAY;
      const rawEnd =
        toDayStart(task.dueDate ?? task.due_date) ??
        start + 2 * MS_PER_DAY;
      const end = Math.max(start, rawEnd);
      const progress = Math.min(
        100,
        Math.max(0, Number(task.progressPercent ?? task.progress_percent ?? (task.status === 'Completed' ? 100 : 0)) || 0)
      );
      const isOverdue = task.status !== 'Completed' && end < nowDay;
      return {
        raw: task,
        id: task.id ?? task._id ?? `task-${idx}`,
        title: task.title ?? 'Untitled Task',
        status: task.status ?? 'Todo',
        assignee: task.assignee ?? 'Unassigned',
        start,
        end,
        progress,
        isOverdue,
      };
    });

    if (normalized.length === 0) {
      return { items: [], minDay: nowDay, totalDays: 14 };
    }

    const minStart = Math.min(...normalized.map((i) => i.start), nowDay) - 2 * MS_PER_DAY;
    const maxEnd = Math.max(...normalized.map((i) => i.end), nowDay) + 7 * MS_PER_DAY;
    const spanDays = Math.max(14, Math.ceil((maxEnd - minStart) / MS_PER_DAY) + 1);

    return { items: normalized, minDay: minStart, totalDays: spanDays };
  }, [tasks, nowDay]);

  const handleShift = async (item, deltaDays) => {
    if (!onUpdateDates) return;
    const nextStart = item.start + deltaDays * MS_PER_DAY;
    const nextEnd = item.end + deltaDays * MS_PER_DAY;
    setSavingId(item.id);
    try {
      await onUpdateDates(item.id, {
        startDate: toInputDate(nextStart),
        dueDate: toInputDate(nextEnd),
      });
    } finally {
      setSavingId(null);
    }
  };

  const trackWidth = totalDays * dayWidth;
  const todayOffset = ((nowDay - minDay) / MS_PER_DAY) * dayWidth;

  return (
    <div className="gantt-wrapper">
      <div className="gantt-toolbar">
        <div className="gantt-zoom-group">
          <button type="button" onClick={() => setZoom('day')} className={zoom === 'day' ? 'active' : ''}>Day</button>
          <button type="button" onClick={() => setZoom('week')} className={zoom === 'week' ? 'active' : ''}>Week</button>
          <button type="button" onClick={() => setZoom('month')} className={zoom === 'month' ? 'active' : ''}>Month</button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="gantt-empty">No tasks available for timeline.</div>
      ) : (
        <div className="gantt-scroll">
          <div className="gantt-grid" style={{ width: `${320 + trackWidth}px` }}>
            <div className="gantt-header">
              <div className="gantt-col-meta">Task</div>
              <div className="gantt-col-track" style={{ width: `${trackWidth}px` }}>
                {Array.from({ length: totalDays }).map((_, i) => {
                  const d = new Date(minDay + i * MS_PER_DAY);
                  return (
                    <div key={i} className="gantt-tick" style={{ width: `${dayWidth}px` }}>
                      {d.getDate()}/{d.getMonth() + 1}
                    </div>
                  );
                })}
              </div>
            </div>

            {items.map((item) => {
              const left = ((item.start - minDay) / MS_PER_DAY) * dayWidth;
              const width = Math.max(dayWidth, ((item.end - item.start) / MS_PER_DAY + 1) * dayWidth);

              return (
                <div key={item.id} className="gantt-row">
                  <div className="gantt-col-meta">
                    <div className="gantt-task-title">{item.title}</div>
                    <div className="gantt-task-sub">{item.assignee} · {item.progress}%</div>
                  </div>
                  <div className="gantt-col-track" style={{ width: `${trackWidth}px` }}>
                    <div className="gantt-today-line" style={{ left: `${todayOffset}px` }} />
                    <div
                      className={`gantt-bar ${item.isOverdue ? 'overdue' : ''} ${item.status === 'Completed' ? 'done' : ''}`}
                      style={{ left: `${left}px`, width: `${width}px` }}
                    >
                      <div className="gantt-bar-fill" style={{ width: `${item.progress}%` }} />
                      <span className="gantt-bar-label">
                        {toInputDate(item.start)} → {toInputDate(item.end)}
                      </span>
                    </div>
                    {onUpdateDates && (
                      <div className="gantt-row-actions">
                        <button type="button" disabled={savingId === item.id} onClick={() => handleShift(item, -1)}>-1d</button>
                        <button type="button" disabled={savingId === item.id} onClick={() => handleShift(item, 1)}>+1d</button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
