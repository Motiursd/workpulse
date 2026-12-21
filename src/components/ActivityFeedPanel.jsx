import React, { useMemo, useState } from 'react';

export default function ActivityFeedPanel({
  events = [],
  streaming = false,
  onToggleStream,
  onLogEvent,
}) {
  const [entityFilter, setEntityFilter] = useState('all');
  const [verb, setVerb] = useState('updated');
  const [entityType, setEntityType] = useState('task');
  const [entityId, setEntityId] = useState('');
  const [summary, setSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const entityTypes = useMemo(() => {
    const set = new Set(['all']);
    for (const ev of events) {
      const t = String(ev.entityType ?? ev.entity_type ?? '').trim().toLowerCase();
      if (t) set.add(t);
    }
    return [...set];
  }, [events]);

  const visibleEvents = useMemo(() => {
    if (entityFilter === 'all') return events;
    return events.filter(
      (ev) => String(ev.entityType ?? ev.entity_type ?? '').trim().toLowerCase() === entityFilter
    );
  }, [events, entityFilter]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanSummary = summary.trim();
    const cleanEntityId = entityId.trim() || `ent_${Date.now()}`;
    if (!cleanSummary || !onLogEvent) return;

    setSubmitting(true);
    try {
      await onLogEvent({
        verb: verb.trim() || 'updated',
        entityType: entityType.trim() || 'task',
        entityId: cleanEntityId,
        summary: cleanSummary,
      });
      setSummary('');
      setEntityId('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rtc-activity-panel">
      <div className="rtc-activity-toolbar">
        <div className="rtc-activity-filters">
          <select value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)}>
            {entityTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {onToggleStream && (
          <button type="button" onClick={() => onToggleStream(!streaming)}>
            {streaming ? 'Pause Live Stream' : 'Go Live (SSE)'}
          </button>
        )}
      </div>

      {onLogEvent && (
        <form className="rtc-activity-form" onSubmit={handleSubmit}>
          <input
            type="text"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            placeholder="Entity type"
          />
          <input
            type="text"
            value={verb}
            onChange={(e) => setVerb(e.target.value)}
            placeholder="Verb"
          />
          <input
            type="text"
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            placeholder="Entity ID"
          />
          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Activity summary"
          />
          <button type="submit" disabled={submitting}>
            Log Event
          </button>
        </form>
      )}

      <div className="rtc-activity-list">
        {visibleEvents.map((ev) => {
          const id = ev.id ?? ev._id;
          return (
            <div key={id} className="rtc-activity-item">
              <div className="rtc-activity-meta">
                <strong>{ev.actorId ?? ev.actor_id ?? 'system'}</strong>
                <span>{ev.verb}</span>
                <span>
                  {ev.entityType ?? ev.entity_type}:{ev.entityId ?? ev.entity_id}
                </span>
              </div>
              <div className="rtc-activity-summary">{ev.summary}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
