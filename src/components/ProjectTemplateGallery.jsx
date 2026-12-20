import React, { useState } from 'react';

export default function ProjectTemplateGallery({
  templates = [],
  onCreateTemplate,
  onUseTemplate,
  onDeleteTemplate,
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('software');
  const [durationDays, setDurationDays] = useState(14);
  const [projectName, setProjectName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || !onCreateTemplate) return;
    setSubmitting(true);
    try {
      await onCreateTemplate({
        name: name.trim(),
        category: category.trim() || 'general',
        defaultDurationDays: Number(durationDays) || 14,
        blueprint: { milestones: [], tasks: [] },
      });
      setName('');
      setDurationDays(14);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="template-gallery">
      <form className="template-form" onSubmit={handleCreate}>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Template name"
        />
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Category"
        />
        <input
          type="number"
          min="1"
          value={durationDays}
          onChange={(e) => setDurationDays(e.target.value)}
        />
        <button type="submit" disabled={submitting}>
          Save Template
        </button>
      </form>

      <div className="template-project-name">
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          placeholder="New project name"
        />
      </div>

      <div className="template-grid">
        {templates.map((tpl) => {
          const id = tpl.id ?? tpl._id;
          return (
            <div key={id} className="template-card">
              <div className="template-head">
                <strong>{tpl.name}</strong>
                <span>{tpl.defaultDurationDays ?? 14}d</span>
              </div>
              {tpl.description && <div className="template-desc">{tpl.description}</div>}
              <div className="template-meta">
                <span>{tpl.category || 'general'}</span>
                {onUseTemplate && (
                  <button
                    type="button"
                    onClick={() =>
                      onUseTemplate(id, {
                        projectName: projectName.trim() || tpl.name,
                      })
                    }
                  >
                    Use Template
                  </button>
                )}
                {onDeleteTemplate && (
                  <button type="button" onClick={() => onDeleteTemplate(id)}>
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
