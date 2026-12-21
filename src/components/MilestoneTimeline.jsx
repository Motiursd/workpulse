import React, { useState } from 'react';

const STATUSES = ['planned', 'in_progress', 'completed', 'at_risk'];

export default function MilestoneTimeline({
  milestones = [],
  onAddMilestone,
  onUpdateMilestone,
  onDeleteMilestone,
}) {
  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !targetDate || !onAddMilestone) return;
    setSubmitting(true);
    try {
      await onAddMilestone({
        title: title.trim(),
        targetDate,
        description: description.trim(),
        status: 'planned',
      });
      setTitle('');
      setTargetDate('');
      setDescription('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="milestone-wrapper">
      <form className="milestone-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Milestone title"
        />
        <input
          type="date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
        />
        <button type="submit" disabled={submitting}>
          Add
        </button>
      </form>

      <div className="milestone-list">
        {milestones.map((m) => {
          const id = m.id ?? m._id;
          const dateLabel = m.targetDate ? String(m.targetDate).slice(0, 10) : '';
          return (
            <div key={id} className={`milestone-card status-${m.status || 'planned'}`}>
              <div className="milestone-head">
                <strong>{m.title}</strong>
                <span>{dateLabel}</span>
              </div>
              {m.description && <div className="milestone-desc">{m.description}</div>}
              <div className="milestone-actions">
                {onUpdateMilestone && (
                  <select
                    value={m.status || 'planned'}
                    onChange={(e) => onUpdateMilestone(id, { status: e.target.value })}
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                )}
                {onDeleteMilestone && (
                  <button type="button" onClick={() => onDeleteMilestone(id)}>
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
