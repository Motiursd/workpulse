import React, { useState } from 'react';

const BUCKETS = ['product', 'technical_debt', 'bugs', 'ideas'];
const STATUSES = ['draft', 'refined', 'ready', 'archived'];

export default function BacklogBoard({
  items = [],
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}) {
  const [title, setTitle] = useState('');
  const [bucket, setBucket] = useState('product');
  const [storyPoints, setStoryPoints] = useState(3);
  const [filterBucket, setFilterBucket] = useState('all');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !onAddItem) return;
    setSubmitting(true);
    try {
      await onAddItem({
        title: title.trim(),
        bucket,
        status: 'ready',
        storyPoints: Number(storyPoints) || 0,
      });
      setTitle('');
      setStoryPoints(3);
    } finally {
      setSubmitting(false);
    }
  };

  const visibleItems =
    filterBucket === 'all' ? items : items.filter((item) => item.bucket === filterBucket);

  return (
    <div className="backlog-wrapper">
      <form className="backlog-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Backlog item title"
        />
        <select value={bucket} onChange={(e) => setBucket(e.target.value)}>
          {BUCKETS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <input
          type="number"
          value={storyPoints}
          onChange={(e) => setStoryPoints(e.target.value)}
        />
        <button type="submit" disabled={submitting}>
          Add
        </button>
      </form>

      <div className="backlog-filter">
        <select value={filterBucket} onChange={(e) => setFilterBucket(e.target.value)}>
          <option value="all">all</option>
          {BUCKETS.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      <div className="backlog-list">
        {visibleItems.map((item) => {
          const id = item.id ?? item._id;
          return (
            <div key={id} className="backlog-card">
              <div className="backlog-head">
                <strong>{item.title}</strong>
                <span>{item.storyPoints ?? 0} pts</span>
              </div>
              <div className="backlog-meta">
                <span>{item.bucket}</span>
                {onUpdateItem && (
                  <select
                    value={item.status || 'ready'}
                    onChange={(e) => onUpdateItem(id, { status: e.target.value })}
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                )}
                {onDeleteItem && (
                  <button type="button" onClick={() => onDeleteItem(id)}>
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
