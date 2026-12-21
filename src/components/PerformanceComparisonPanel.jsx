import React, { useMemo, useState } from 'react';

export default function PerformanceComparisonPanel({
  snapshots = [],
  onRecordSnapshot,
  onDeleteSnapshot,
}) {
  const [periodLabel, setPeriodLabel] = useState('Sprint 1');
  const [teamName, setTeamName] = useState('');
  const [completedTasks, setCompletedTasks] = useState(12);
  const [onTimeRatePct, setOnTimeRatePct] = useState(90);
  const [velocityPoints, setVelocityPoints] = useState(34);
  const [avgCycleHours, setAvgCycleHours] = useState(18);
  const [periodFilter, setPeriodFilter] = useState('all');

  const periods = useMemo(() => {
    const set = new Set(snapshots.map((s) => s.periodLabel ?? s.period_label).filter(Boolean));
    return ['all', ...set];
  }, [snapshots]);

  const ranked = useMemo(() => {
    const base =
      periodFilter === 'all'
        ? snapshots
        : snapshots.filter((s) => (s.periodLabel ?? s.period_label) === periodFilter);

    return [...base]
      .map((s) => {
        const done = Number(s.completedTasks ?? s.completed_tasks ?? 0);
        const rate = Number(s.onTimeRatePct ?? s.on_time_rate_pct ?? 0);
        const vel = Number(s.velocityPoints ?? s.velocity_points ?? 0);
        const score =
          s.compositeScore !== undefined
            ? Number(s.compositeScore)
            : Number(
                (Math.min(40, done * 2) + Math.min(35, rate * 0.35) + Math.min(25, vel * 0.5)).toFixed(1)
              );
        return { ...s, compositeScore: score };
      })
      .sort((a, b) => b.compositeScore - a.compositeScore);
  }, [snapshots, periodFilter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!periodLabel.trim() || !teamName.trim() || !onRecordSnapshot) return;
    await onRecordSnapshot({
      periodLabel: periodLabel.trim(),
      teamName: teamName.trim(),
      completedTasks: Number(completedTasks) || 0,
      onTimeRatePct: Number(onTimeRatePct) || 0,
      velocityPoints: Number(velocityPoints) || 0,
      avgCycleHours: Number(avgCycleHours) || 0,
    });
    setTeamName('');
  };

  return (
    <div className="atm-perf-panel">
      <form className="atm-perf-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={periodLabel}
          onChange={(e) => setPeriodLabel(e.target.value)}
          placeholder="Period (e.g. Sprint 1)"
        />
        <input
          type="text"
          value={teamName}
          onChange={(e) => setTeamName(e.target.value)}
          placeholder="Team name"
        />
        <input
          type="number"
          min="0"
          value={completedTasks}
          onChange={(e) => setCompletedTasks(e.target.value)}
          placeholder="Completed"
        />
        <input
          type="number"
          min="0"
          max="100"
          value={onTimeRatePct}
          onChange={(e) => setOnTimeRatePct(e.target.value)}
          placeholder="On-time %"
        />
        <input
          type="number"
          min="0"
          value={velocityPoints}
          onChange={(e) => setVelocityPoints(e.target.value)}
          placeholder="Velocity"
        />
        <input
          type="number"
          min="0"
          step="0.5"
          value={avgCycleHours}
          onChange={(e) => setAvgCycleHours(e.target.value)}
          placeholder="Cycle hrs"
        />
        <button type="submit">Add Snapshot</button>
      </form>

      <div className="atm-perf-toolbar">
        <select value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)}>
          {periods.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      <div className="atm-perf-list">
        {ranked.map((row, index) => {
          const id = row.id ?? row._id;
          return (
            <div key={id} className="atm-perf-card">
              <div className="atm-card-head">
                <strong>
                  #{index + 1} {row.teamName ?? row.team_name}
                </strong>
                <span>Score: {row.compositeScore}</span>
              </div>
              <div className="atm-meta">
                <span>{row.periodLabel ?? row.period_label}</span>
                <span> · </span>
                <span>Done: {row.completedTasks ?? row.completed_tasks ?? 0}</span>
                <span> · </span>
                <span>On-time: {row.onTimeRatePct ?? row.on_time_rate_pct ?? 0}%</span>
                <span> · </span>
                <span>Velocity: {row.velocityPoints ?? row.velocity_points ?? 0}</span>
                <span> · </span>
                <span>Cycle: {row.avgCycleHours ?? row.avg_cycle_hours ?? 0}h</span>
              </div>
              {onDeleteSnapshot && (
                <button type="button" onClick={() => onDeleteSnapshot(id)}>
                  Delete
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
