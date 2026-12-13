import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { sendList } from '../listQuery.js';

export function listProjects(req, res) {
  return sendList(req, res, [...req.app.locals.projects.values()], {
    message: 'Projects fetched',
    search: ['name', 'category', 'lead', 'description'],
    filters: ['status', 'category', 'lead'],
    sort: ['name', 'category', 'lead', 'status', 'progress', 'deadline', 'updatedAt']
  });
}

export function getProject(req, res) {
  const project = req.app.locals.projects.get(req.params.id);
  if (!project) return fail(res, 404, 'Project not found');
  return ok(res, 'Project fetched', project);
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