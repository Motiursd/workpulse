import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

function Projects() {
  const { projects, addProject, deleteProject } = useApp();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Web Development');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    addProject({ name: name.trim(), category });
    setName('');
  };

  return (
    <div style={{ padding: '20px' }}>
      <h2>Projects</h2>

      <form onSubmit={handleSubmit} style={{ marginBottom: '20px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <input
          type="text"
          placeholder="New project name..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #ccc' }}
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #ccc' }}
        >
          <option value="Web Development">Web Development</option>
          <option value="UI/UX Design">UI/UX Design</option>
          <option value="Backend & DB">Backend & DB</option>
        </select>
        <button type="submit" style={{ padding: '8px 14px', borderRadius: '6px', cursor: 'pointer' }}>
          Add Project
        </button>
      </form>

      <ul>
        {projects.map((project) => (
          <li key={project.id} style={{ marginBottom: '8px' }}>
            <strong>{project.name}</strong> — {project.category} ({project.progress}%){' '}
            <button
              type="button"
              onClick={() => deleteProject(project.id)}
              style={{ marginLeft: '8px', cursor: 'pointer' }}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Projects;