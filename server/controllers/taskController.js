import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { sendList } from '../listQuery.js';

function withProject(task, projects) {
  return {
    ...task,
    project: projects.get(task.projectId).name
  };
}

export function listTasks(req, res) {
  const { tasks, projects } = req.app.locals;
  const data = [...tasks.values()].map(task => withProject(task, projects));
  return sendList(req, res, data, {
    message: 'Tasks fetched',
    search: ['title', 'description', 'project', 'assignee'],
    filters: ['status', 'projectId', 'priority', 'assignee'],
    sort: ['title', 'status', 'priority', 'project', 'assignee', 'dueDate', 'updatedAt']
  });
}

export function getTask(req, res) {
  const { tasks, projects } = req.app.locals;
  const task = tasks.get(req.params.id);
  if (!task) return fail(res, 404, 'Task not found');
  return ok(res, 'Task fetched', withProject(task, projects));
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