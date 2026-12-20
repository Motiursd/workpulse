import React, { useState } from 'react';

export default function SubtaskList({
  subtasks = [],
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}) {
  const [title, setTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || !onAddSubtask) return;
    setSubmitting(true);
    try {
      await onAddSubtask({ title: clean, status: 'Todo' });
      setTitle('');
    } finally {
      setSubmitting(false);
    }
  };

  const renderNode = (item, level = 0) => {
    const id = item.id ?? item._id;
    const isDone = item.status === 'Completed';
    const children = Array.isArray(item.children) ? item.children : [];

    return (
      <div key={id} className="subtask-node" style={{ marginLeft: `${level * 18}px` }}>
        <div className="subtask-row">
          <input
            type="checkbox"
            checked={isDone}
            onChange={() => onToggleSubtask && onToggleSubtask(item)}
          />
          <span className={isDone ? 'subtask-done' : ''}>{item.title}</span>
          {onDeleteSubtask && (
            <button type="button" onClick={() => onDeleteSubtask(id)}>
              Delete
            </button>
          )}
        </div>
        {children.map((child) => renderNode(child, level + 1))}
      </div>
    );
  };

  return (
    <div className="subtask-wrapper">
      <form className="subtask-form" onSubmit={handleSubmit}>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add subtask"
        />
        <button type="submit" disabled={submitting}>
          Add
        </button>
      </form>
      <div className="subtask-tree">{subtasks.map((item) => renderNode(item, 0))}</div>
    </div>
  );
}
