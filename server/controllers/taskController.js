import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';

function withProject(task, projects) {
  return {
    ...task,
    project: projects.get(task.projectId).name
  };
}

export function listTasks(req, res) {
  const { tasks, projects } = req.app.locals;

  const { projectId, status } = req.query;

  const data = [...tasks.values()]
    .filter(t => !projectId || t.projectId === projectId)
    .filter(t => !status || t.status === status)
    .map(t => withProject(t, projects));

  return ok(res, 'Tasks fetched', data);
}

export function saveTask(req, res) {
  const { tasks, projects } = req.app.locals;

  const { id } = req.params;
  const current = tasks.get(id);

  if (id && !current) {
    return fail(res, 404, 'Task not found');
  }

  const { projectId, project, ...fields } = req.body;

  let link = projectId ?? current?.projectId;

  if (!projectId && project) {
    const matches = [...projects.values()]
      .filter(p => p.name === project);

    if (matches.length > 1) {
      return fail(
        res,
        409,
        'Use projectId for duplicate names'
      );
    }

    if (!matches.length) {
      return fail(res, 404, 'Project not found');
    }

    link = matches[0].id;
  }

  if (!link) {
    return fail(
      res,
      400,
      'projectId or project is required'
    );
  }

  if (!projects.has(link)) {
    return fail(res, 404, 'Project not found');
  }

  if (project && projects.get(link).name !== project) {
    return fail(
      res,
      400,
      'project and projectId do not match'
    );
  }

  const task = {
    status: 'Todo',
    priority: 'Medium',
    assignee: 'Unassigned',
    dueDate: '',
    description: '',

    ...current,
    ...fields,

    id: id || randomUUID(),
    projectId: link,
    updatedAt: new Date().toISOString()
  };

  tasks.set(task.id, task);

  const data = withProject(task, projects);

  return id
    ? ok(res, 'Task updated', data)
    : ok(res, 'Task created', data, 201);
}

export function deleteTask(req, res) {
  const { id } = req.params;

  if (!req.app.locals.tasks.delete(id)) {
    return fail(res, 404, 'Task not found');
  }

  return ok(res, 'Task deleted', { id });
}