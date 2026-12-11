import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';

export function listProjects(req, res) {
  const { projects } = req.app.locals;

  return ok(
    res,
    'Projects fetched',
    [...projects.values()]
  );
}

export function saveProject(req, res) {
  const { projects } = req.app.locals;

  const id = req.params.id;
  const current = projects.get(id);

  if (id && !current) {
    return fail(res, 404, 'Project not found');
  }

  const project = {
    category: 'General',
    lead: 'Unassigned',
    progress: 0,
    status: 'In Progress',
    deadline: '',
    description: '',

    ...current,
    ...req.body,

    id: id || randomUUID(),
    updatedAt: new Date().toISOString()
  };

  if (project.status === 'Completed') {
    project.progress = 100;
  }

  projects.set(project.id, project);

  return id
    ? ok(res, 'Project updated', project)
    : ok(res, 'Project created', project, 201);
}

export function deleteProject(req, res) {
  const { projects, tasks } = req.app.locals;

  const { id } = req.params;

  if (!projects.delete(id)) {
    return fail(res, 404, 'Project not found');
  }

  for (const task of tasks.values()) {
    if (task.projectId === id) {
      tasks.delete(task.id);
    }
  }

  return ok(res, 'Project deleted', { id });
}