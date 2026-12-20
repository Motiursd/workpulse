import React, { useState } from 'react';

const FREQUENCIES = ['daily', 'weekly', 'biweekly', 'monthly', 'custom'];

export default function RecurringTaskManager({
  rules = [],
  onAddRule,
  onTriggerRule,
  onToggleRule,
  onDeleteRule,
}) {
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState('weekly');
  const [intervalValue, setIntervalValue] = useState(1);
  const [nextRunAt, setNextRunAt] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !nextRunAt || !onAddRule) return;
    setSubmitting(true);
    try {
      await onAddRule({
        title: title.trim(),
        frequency,
        intervalValue: Number(intervalValue) || 1,
        nextRunAt,
      });
      setTitle('');
      setIntervalValue(1);
      setNextRunAt('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="recurring-wrapper">
      <form className="recurring-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Recurring task title"
        />
        <select value={frequency} onChange={(e) => setFrequency(e.target.value)}>
          {FREQUENCIES.map((freq) => (
            <option key={freq} value={freq}>
              {freq}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="1"
          value={intervalValue}
          onChange={(e) => setIntervalValue(e.target.value)}
        />
        <input
          type="date"
          value={nextRunAt}
          onChange={(e) => setNextRunAt(e.target.value)}
        />
        <button type="submit" disabled={submitting}>
          Add
        </button>
      </form>

      <div className="recurring-list">
        {rules.map((rule) => {
          const id = rule.id ?? rule._id;
          return (
            <div key={id} className="recurring-card">
              <div className="recurring-head">
                <strong>{rule.title}</strong>
                <span>
                  {rule.frequency} · every {rule.intervalValue ?? 1}
                </span>
              </div>
              <div className="recurring-meta">
                <span>Next: {String(rule.nextRunAt || '').slice(0, 10)}</span>
                {onTriggerRule && (
                  <button type="button" onClick={() => onTriggerRule(id)}>
                    Run Now
                  </button>
                )}
                {onToggleRule && (
                  <button
                    type="button"
                    onClick={() => onToggleRule(id, !(rule.isActive ?? true))}
                  >
                    {(rule.isActive ?? true) ? 'Pause' : 'Resume'}
                  </button>
                )}
                {onDeleteRule && (
                  <button type="button" onClick={() => onDeleteRule(id)}>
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
