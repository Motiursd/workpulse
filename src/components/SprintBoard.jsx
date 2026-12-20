import React, { useState } from 'react';

const STATUSES = ['planned', 'active', 'completed', 'cancelled'];

export default function SprintBoard({
  sprints = [],
  onCreateSprint,
  onUpdateSprintStatus,
}) {
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [capacityPoints, setCapacityPoints] = useState(20);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !startDate || !endDate || !onCreateSprint) return;
    setSubmitting(true);
    try {
      await onCreateSprint({
        name: name.trim(),
        goal: goal.trim(),
        startDate,
        endDate,
        capacityPoints: Number(capacityPoints) || 0,
      });
      setName('');
      setGoal('');
      setStartDate('');
      setEndDate('');
      setCapacityPoints(20);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sprint-wrapper">
      <form className="sprint-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Sprint name"
        />
        <input
          type="text"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Sprint goal"
        />
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
        />
        <input
          type="number"
          value={capacityPoints}
          onChange={(e) => setCapacityPoints(e.target.value)}
        />
        <button type="submit" disabled={submitting}>
          Create
        </button>
      </form>

      <div className="sprint-list">
        {sprints.map((sp) => {
          const id = sp.id ?? sp._id;
          const taskList = Array.isArray(sp.tasks) ? sp.tasks : [];
          const committedPoints = taskList.reduce(
            (sum, t) => sum + (Number(t.storyPoints) || 0),
            0
          );

          return (
            <div key={id} className="sprint-card">
              <div className="sprint-head">
                <strong>{sp.name}</strong>
                <span>
                  {committedPoints} / {sp.capacityPoints ?? 0} pts
                </span>
              </div>
              {sp.goal && <div className="sprint-goal">{sp.goal}</div>}
              <div className="sprint-meta">
                <span>
                  {String(sp.startDate || '').slice(0, 10)} → {String(sp.endDate || '').slice(0, 10)}
                </span>
                {onUpdateSprintStatus && (
                  <select
                    value={sp.status || 'planned'}
                    onChange={(e) => onUpdateSprintStatus(id, e.target.value)}
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
