import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
import { sendList } from '../listQuery.js';
import { pool } from '../db.js';

const fallbackTasksStore = new Map();
const fallbackProjectsStore = new Map();

function hasDatabasePool(req) {
  if (
    process.env.NODE_ENV === 'test' &&
    (req?.app?.locals?.projects instanceof Map ||
      req?.app?.locals?.tasks instanceof Map)
  ) {
    return false;
  }
  return Boolean(
    pool &&
      typeof pool.connect === 'function' &&
      typeof pool.query === 'function'
  );
}

function getMemoryTasksMap(req) {
  if (req?.app?.locals?.tasks instanceof Map) {
    return req.app.locals.tasks;
  }
  return fallbackTasksStore;
}

function getMemoryProjectsMap(req) {
  if (req?.app?.locals?.projects instanceof Map) {
    return req.app.locals.projects;
  }
  return fallbackProjectsStore;
}

function normalizeDueDate(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed ? trimmed : null;
}

function normalizeProgress(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.trunc(num)));
}

function mapTaskRow(row, projectNameMap = null) {
  if (!row) return null;
  const payload = row.data && typeof row.data === 'object' ? row.data : {};
  const projectId = row.project_id ?? row.projectId ?? payload.projectId ?? null;
  const projectName =
    row.project_name ??
    row.project ??
    (projectNameMap && projectId ? projectNameMap.get(String(projectId)) : null) ??
    payload.project ??
    '';

  return {
    id: row.id,
    projectId,
    project: projectName,
    title: row.title ?? payload.title ?? '',
    description: row.description ?? payload.description ?? '',
    status: row.status ?? payload.status ?? 'Todo',
    priority: row.priority ?? payload.priority ?? 'Medium',
    assignee: row.assignee ?? payload.assignee ?? 'Unassigned',
    startDate: row.start_date ?? row.startDate ?? payload.startDate ?? '',
    dueDate: row.due_date ?? row.dueDate ?? payload.dueDate ?? '',
    progressPercent: normalizeProgress(
      row.progress_percent ?? row.progressPercent ?? payload.progressPercent,
      0
    ),
    createdAt: row.created_at ?? row.createdAt ?? payload.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? payload.updatedAt ?? null,
  };
}

export async function listTasks(req, res) {
  try {
    let data;

    if (!hasDatabasePool(req)) {
      const tasksStore = getMemoryTasksMap(req);
      const projectsStore = getMemoryProjectsMap(req);
      const projectNameMap = new Map(
        Array.from(projectsStore.values()).map((p) => [String(p.id), p.name || ''])
      );
      data = Array.from(tasksStore.values()).map((row) =>
        mapTaskRow(row, projectNameMap)
      );
    } else {
      const result = await pool.query(
        `SELECT t.*, p.name AS project_name
         FROM tasks t
         LEFT JOIN projects p ON p.id = t.project_id
         ORDER BY t.updated_at DESC NULLS LAST, t.id DESC`
      );
      data = result.rows.map((row) => mapTaskRow(row));
    }

    return sendList(req, res, data, {
      message: 'Tasks fetched',
      search: ['title', 'description', 'project', 'assignee'],
      filters: ['status', 'projectId', 'priority', 'assignee'],
      sort: [
        'title',
        'status',
        'priority',
        'project',
        'assignee',
        'dueDate',
        'updatedAt',
      ],
    });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch tasks');
  }
}

export async function getTask(req, res) {
  try {
    if (!hasDatabasePool(req)) {
      const tasksStore = getMemoryTasksMap(req);
      const projectsStore = getMemoryProjectsMap(req);
      const rawTask = tasksStore.get(req.params.id);
      if (!rawTask) return fail(res, 404, 'Task not found');

      const projectNameMap = new Map(
        Array.from(projectsStore.values()).map((p) => [String(p.id), p.name || ''])
      );
      const task = mapTaskRow(rawTask, projectNameMap);
      return ok(res, 'Task fetched', task);
    }

    const result = await pool.query(
      `SELECT t.*, p.name AS project_name
       FROM tasks t
       LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.id = $1
       LIMIT 1`,
      [req.params.id]
    );
    const task = mapTaskRow(result.rows[0]);
    if (!task) return fail(res, 404, 'Task not found');
    return ok(res, 'Task fetched', task);
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch task');
  }
}

export async function saveTask(req, res) {
  const { id } = req.params;
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { projectId, project, ...fields } = body;

  if (!hasDatabasePool(req)) {
    try {
      const tasksStore = getMemoryTasksMap(req);
      const projectsStore = getMemoryProjectsMap(req);

      let current = null;
      if (id) {
        current = mapTaskRow(tasksStore.get(id));
        if (!current) {
          return fail(res, 404, 'Task not found');
        }
      }

      let link = projectId ?? current?.projectId ?? null;

      if (!projectId && project) {
        const matches = Array.from(projectsStore.values()).filter(
          (p) => p?.name === project
        );
        if (matches.length > 1) {
          return fail(res, 409, 'Use projectId for duplicate names');
        }
        if (!matches.length) {
          return fail(res, 404, 'Project not found');
        }
        link = matches[0].id;
      }

      if (!link) {
        return fail(res, 400, 'projectId or project is required');
      }

      const linkedProject = projectsStore.get(link);
      if (!linkedProject) {
        return fail(res, 404, 'Project not found');
      }

      if (project && linkedProject.name !== project) {
        return fail(res, 400, 'project and projectId do not match');
      }

      const taskId = id || randomUUID();
      const nowIso = new Date().toISOString();

      const task = {
        id: taskId,
        projectId: linkedProject.id,
        project: linkedProject.name || '',
        title: fields.title ?? current?.title ?? '',
        description: fields.description ?? current?.description ?? '',
        status: fields.status ?? current?.status ?? 'Todo',
        priority: fields.priority ?? current?.priority ?? 'Medium',
        assignee: fields.assignee ?? current?.assignee ?? 'Unassigned',
        startDate: fields.startDate ?? current?.startDate ?? '',
        dueDate: fields.dueDate ?? current?.dueDate ?? '',
        progressPercent: normalizeProgress(
          fields.progressPercent,
          current?.progressPercent ?? 0
        ),
        createdAt: current?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      tasksStore.set(taskId, task);

      return id
        ? ok(res, 'Task updated', task)
        : ok(res, 'Task created', task, 201);
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to save task');
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let current = null;
    if (id) {
      const existingRes = await client.query(
        `SELECT * FROM tasks WHERE id = $1 LIMIT 1`,
        [id]
      );
      current = mapTaskRow(existingRes.rows[0]);
      if (!current) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Task not found');
      }
    }

    let link = projectId ?? current?.projectId ?? null;

    if (!projectId && project) {
      const matchesRes = await client.query(
        `SELECT id, name FROM projects WHERE name = $1`,
        [project]
      );

      if (matchesRes.rows.length > 1) {
        await client.query('ROLLBACK');
        return fail(res, 409, 'Use projectId for duplicate names');
      }

      if (!matchesRes.rows.length) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Project not found');
      }

      link = matchesRes.rows[0].id;
    }

    if (!link) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'projectId or project is required');
    }

    const projectRes = await client.query(
      `SELECT id, name FROM projects WHERE id = $1 LIMIT 1`,
      [link]
    );
    const linkedProject = projectRes.rows[0];

    if (!linkedProject) {
      await client.query('ROLLBACK');
      return fail(res, 404, 'Project not found');
    }

    if (project && linkedProject.name !== project) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'project and projectId do not match');
    }

    const taskId = id || randomUUID();
    const nowIso = new Date().toISOString();

    const task = {
      id: taskId,
      projectId: linkedProject.id,
      title: fields.title ?? current?.title ?? '',
      description: fields.description ?? current?.description ?? '',
      status: fields.status ?? current?.status ?? 'Todo',
      priority: fields.priority ?? current?.priority ?? 'Medium',
      assignee: fields.assignee ?? current?.assignee ?? 'Unassigned',
      dueDate: normalizeDueDate(fields.dueDate ?? current?.dueDate ?? null),
      progressPercent: normalizeProgress(
        fields.progressPercent,
        current?.progressPercent ?? 0
      ),
      createdAt: current?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    let savedRow;
    if (id) {
      const updateRes = await client.query(
        `UPDATE tasks
         SET project_id = $2,
             title = $3,
             description = $4,
             status = $5,
             priority = $6,
             assignee = $7,
             due_date = $8,
             updated_at = $9
         WHERE id = $1
         RETURNING *`,
        [
          task.id,
          task.projectId,
          task.title,
          task.description,
          task.status,
          task.priority,
          task.assignee,
          task.dueDate,
          task.updatedAt,
        ]
      );
      savedRow = updateRes.rows[0];
    } else {
      const insertRes = await client.query(
        `INSERT INTO tasks (
           id, project_id, title, description, status,
           priority, assignee, due_date, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING *`,
        [
          task.id,
          task.projectId,
          task.title,
          task.description,
          task.status,
          task.priority,
          task.assignee,
          task.dueDate,
          task.createdAt,
          task.updatedAt,
        ]
      );
      savedRow = insertRes.rows[0];
    }

    await client.query('COMMIT');

    const projectMap = new Map([[String(linkedProject.id), linkedProject.name || '']]);
    const data = mapTaskRow(savedRow, projectMap);

    return id
      ? ok(res, 'Task updated', data)
      : ok(res, 'Task created', data, 201);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return fail(res, 500, err?.message || 'Failed to save task');
  } finally {
    client.release();
  }
}

export async function deleteTask(req, res) {
  try {
    const { id } = req.params;

    if (!hasDatabasePool(req)) {
      const tasksStore = getMemoryTasksMap(req);
      if (!tasksStore.has(id)) {
        return fail(res, 404, 'Task not found');
      }
      tasksStore.delete(id);
      return ok(res, 'Task deleted', { id });
    }

    const result = await pool.query(
      `DELETE FROM tasks WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.rowCount === 0) {
      return fail(res, 404, 'Task not found');
    }

    return ok(res, 'Task deleted', { id });
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to delete task');
  }
}
