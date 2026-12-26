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

function normalizeTimestamp(val) {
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

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function getUserEmail(req) {
  return String(req.user?.email || '').trim().toLowerCase() || null;
}

function isGlobalAdmin(req) {
  const role = String(req.user?.role || '').toLowerCase();
  return role === 'super_admin' || role === 'platform_admin';
}

function getRequestedWorkspaceId(req, body = null) {
  const candidate =
    req.workspaceId ||
    req.params?.workspaceId ||
    req.user?.workspaceId ||
    req.user?.workspace_id ||
    req.headers?.['x-workspace-id'] ||
    body?.workspaceId ||
    body?.workspace_id ||
    'ws-default';
  const trimmed = String(candidate || '').trim();
  return trimmed || 'ws-default';
}

async function verifyWorkspaceMembership(req, clientOrPool, workspaceId) {
  if (isGlobalAdmin(req)) return true;

  const userId = getUserId(req);
  const email = getUserEmail(req);

  const allowedFromToken = Array.isArray(req.user?.workspaceIds)
    ? req.user.workspaceIds.map((w) => String(w))
    : [];
  if (allowedFromToken.length > 0 && !allowedFromToken.includes(String(workspaceId))) {
    return false;
  }

  if (!userId && !email) {
    return process.env.NODE_ENV === 'test';
  }

  if (!clientOrPool || typeof clientOrPool.query !== 'function') {
    return allowedFromToken.includes(String(workspaceId));
  }

  try {
    const res = await clientOrPool.query(
      `SELECT 1
       FROM workspace_members
       WHERE workspace_id = $1
         AND $2::text IS NOT NULL
         AND user_id::text = $2::text
       LIMIT 1`,
      [workspaceId, userId ? String(userId) : null]
    );
    return res.rowCount > 0;
  } catch (err) {
    if (err?.code === '42P01' || err?.code === '42703') {
      try {
        const fallbackRes = await clientOrPool.query(
          `SELECT 1
           FROM team_members
           WHERE workspace_id = $1
             AND ($2::text IS NOT NULL AND LOWER(email) = $2::text)
             AND COALESCE(status, 'Active') IN ('active', 'Active')
           LIMIT 1`,
          [workspaceId, email]
        );
        return fallbackRes.rowCount > 0;
      } catch {
        return false;
      }
    }
    throw err;
  }
}

function mapTaskRow(row, projectNameMap = null, fallbackWorkspaceId = 'ws-default') {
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
    workspaceId:
      row.workspace_id ??
      row.workspaceId ??
      payload.workspaceId ??
      fallbackWorkspaceId,
    projectId,
    project: projectName,
    title: row.title ?? payload.title ?? '',
    description: row.description ?? payload.description ?? '',
    status: row.status ?? payload.status ?? 'Todo',
    priority: row.priority ?? payload.priority ?? 'Medium',
    assignee: row.assignee ?? row.assignee_id ?? payload.assignee ?? 'Unassigned',
    assigneeId: row.assignee_id ?? payload.assigneeId ?? null,
    createdBy: row.created_by ?? payload.createdBy ?? null,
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

function mapPgTaskError(res, err, fallbackMessage) {
  const code = err?.code;
  if (code === '23505') {
    return fail(res, 409, err?.detail || 'Task already exists');
  }
  if (code === '23503') {
    return fail(res, 400, err?.detail || 'Invalid reference');
  }
  if (code === '22P02' || code === '23502' || code === '23514' || code === '42703') {
    return fail(res, 400, err?.message || 'Invalid task input');
  }
  return fail(res, 500, err?.message || fallbackMessage);
}

async function resolveValidUserId(client, candidate) {
  if (!candidate) return null;
  try {
    const res = await client.query(
      `SELECT id FROM users WHERE id::text = $1::text LIMIT 1`,
      [String(candidate)]
    );
    return res.rowCount > 0 ? res.rows[0].id : null;
  } catch {
    return null;
  }
}

export async function listTasks(req, res) {
  try {
    const workspaceId = getRequestedWorkspaceId(req);
    let data;

    if (!hasDatabasePool(req)) {
      const tasksStore = getMemoryTasksMap(req);
      const projectsStore = getMemoryProjectsMap(req);
      const projectNameMap = new Map(
        Array.from(projectsStore.values())
          .filter(
            (p) =>
              String(p?.workspaceId ?? p?.workspace_id ?? 'ws-default') ===
              String(workspaceId)
          )
          .map((p) => [String(p.id), p.name || ''])
      );
      data = Array.from(tasksStore.values())
        .map((row) => mapTaskRow(row, projectNameMap, workspaceId))
        .filter((t) => String(t.workspaceId) === String(workspaceId));
    } else {
      const isMember = await verifyWorkspaceMembership(req, pool, workspaceId);
      if (!isMember) {
        return fail(res, 403, 'Forbidden for this workspace');
      }

      const result = await pool.query(
        `SELECT t.*, p.workspace_id, p.name AS project_name
         FROM tasks t
         INNER JOIN projects p
           ON p.id = t.project_id
         WHERE p.workspace_id = $1
         ORDER BY t.updated_at DESC NULLS LAST, t.id DESC`,
        [workspaceId]
      );
      data = result.rows.map((row) => mapTaskRow(row, null, workspaceId));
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
    return mapPgTaskError(res, err, 'Failed to fetch tasks');
  }
}

export async function getTask(req, res) {
  try {
    const workspaceId = getRequestedWorkspaceId(req);

    if (!hasDatabasePool(req)) {
      const tasksStore = getMemoryTasksMap(req);
      const projectsStore = getMemoryProjectsMap(req);
      const rawTask = tasksStore.get(req.params.id);
      if (!rawTask) return fail(res, 404, 'Task not found');

      const taskWs = rawTask.workspaceId ?? rawTask.workspace_id ?? 'ws-default';
      if (String(taskWs) !== String(workspaceId)) {
        return fail(res, 404, 'Task not found');
      }

      const projectNameMap = new Map(
        Array.from(projectsStore.values())
          .filter(
            (p) =>
              String(p?.workspaceId ?? p?.workspace_id ?? 'ws-default') ===
              String(workspaceId)
          )
          .map((p) => [String(p.id), p.name || ''])
      );
      const task = mapTaskRow(rawTask, projectNameMap, workspaceId);
      return ok(res, 'Task fetched', task);
    }

    const isMember = await verifyWorkspaceMembership(req, pool, workspaceId);
    if (!isMember) {
      return fail(res, 403, 'Forbidden for this workspace');
    }

    const result = await pool.query(
      `SELECT t.*, p.workspace_id, p.name AS project_name
       FROM tasks t
       INNER JOIN projects p
         ON p.id = t.project_id
       WHERE t.id = $1 AND p.workspace_id = $2
       LIMIT 1`,
      [req.params.id, workspaceId]
    );
    const task = mapTaskRow(result.rows[0], null, workspaceId);
    if (!task) return fail(res, 404, 'Task not found');
    return ok(res, 'Task fetched', task);
  } catch (err) {
    return mapPgTaskError(res, err, 'Failed to fetch task');
  }
}

export async function saveTask(req, res) {
  const { id } = req.params;
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { projectId, project, ...fields } = body;
  const workspaceId = getRequestedWorkspaceId(req, body);

  const headerWs = String(req.headers?.['x-workspace-id'] || '').trim();
  const bodyWs = String(body.workspaceId || body.workspace_id || '').trim();
  if ((headerWs && headerWs !== workspaceId) || (bodyWs && bodyWs !== workspaceId)) {
    return fail(res, 403, 'Workspace mismatch');
  }

  if (!hasDatabasePool(req)) {
    try {
      const tasksStore = getMemoryTasksMap(req);
      const projectsStore = getMemoryProjectsMap(req);

      let current = null;
      if (id) {
        current = mapTaskRow(tasksStore.get(id), null, workspaceId);
        if (!current || String(current.workspaceId) !== String(workspaceId)) {
          return fail(res, 404, 'Task not found');
        }
      }

      let link = projectId ?? current?.projectId ?? null;

      if (!projectId && project) {
        const matches = Array.from(projectsStore.values()).filter(
          (p) =>
            p?.name === project &&
            String(p?.workspaceId ?? p?.workspace_id ?? 'ws-default') ===
              String(workspaceId)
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
      const linkedWs =
        linkedProject?.workspaceId ?? linkedProject?.workspace_id ?? 'ws-default';
      if (!linkedProject || String(linkedWs) !== String(workspaceId)) {
        return fail(res, 404, 'Project not found');
      }

      if (project && linkedProject.name !== project) {
        return fail(res, 400, 'project and projectId do not match');
      }

      const taskId = id || randomUUID();
      const nowIso = new Date().toISOString();

      const task = {
        id: taskId,
        workspaceId,
        projectId: linkedProject.id,
        project: linkedProject.name || '',
        title: fields.title ?? current?.title ?? '',
        description: fields.description ?? current?.description ?? '',
        status: fields.status ?? current?.status ?? 'Todo',
        priority: fields.priority ?? current?.priority ?? 'Medium',
        assignee: fields.assignee ?? current?.assignee ?? 'Unassigned',
        startDate: fields.startDate ?? fields.start_date ?? current?.startDate ?? '',
        dueDate: fields.dueDate ?? fields.due_date ?? current?.dueDate ?? '',
        progressPercent: normalizeProgress(
          fields.progressPercent ?? fields.progress_percent,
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

    const isMember = await verifyWorkspaceMembership(req, client, workspaceId);
    if (!isMember) {
      await client.query('ROLLBACK');
      return fail(res, 403, 'Forbidden for this workspace');
    }

    let current = null;
    if (id) {
      const existingRes = await client.query(
        `SELECT t.*, p.workspace_id
         FROM tasks t
         INNER JOIN projects p
           ON p.id = t.project_id
         WHERE t.id = $1 AND p.workspace_id = $2
         LIMIT 1`,
        [id, workspaceId]
      );
      current = mapTaskRow(existingRes.rows[0], null, workspaceId);
      if (!current) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Task not found');
      }
    }

    let link = projectId ?? current?.projectId ?? null;

    if (!projectId && project) {
      const matchesRes = await client.query(
        `SELECT id, name FROM projects WHERE name = $1 AND workspace_id = $2`,
        [project, workspaceId]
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
      `SELECT id, name FROM projects WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
      [link, workspaceId]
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

    const assigneeCandidate =
      fields.assigneeId ??
      fields.assignee_id ??
      (typeof fields.assignee === 'string' && fields.assignee !== 'Unassigned'
        ? fields.assignee
        : current?.assigneeId ?? null);

    const assigneeId = await resolveValidUserId(client, assigneeCandidate);
    const createdBy = id
      ? current?.createdBy ?? null
      : await resolveValidUserId(client, req.actor?.createdBy ?? getUserId(req));

    const task = {
      id: taskId,
      workspaceId,
      projectId: linkedProject.id,
      project: linkedProject.name || '',
      title: fields.title ?? current?.title ?? '',
      description: fields.description ?? current?.description ?? '',
      status: fields.status ?? current?.status ?? 'Todo',
      priority: fields.priority ?? current?.priority ?? 'Medium',
      assignee: fields.assignee ?? current?.assignee ?? 'Unassigned',
      assigneeId,
      createdBy,
      startDate: normalizeTimestamp(
        fields.startDate ?? fields.start_date ?? current?.startDate ?? null
      ),
      dueDate: normalizeTimestamp(
        fields.dueDate ?? fields.due_date ?? current?.dueDate ?? null
      ),
      progressPercent: normalizeProgress(
        fields.progressPercent ?? fields.progress_percent,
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
             assignee_id = $3,
             title = $4,
             description = $5,
             status = $6,
             priority = $7,
             start_date = $8,
             due_date = $9,
             progress_percent = $10,
             updated_at = $11
         WHERE id = $1
         RETURNING *`,
        [
          task.id,
          task.projectId,
          task.assigneeId,
          task.title,
          task.description,
          task.status,
          task.priority,
          task.startDate,
          task.dueDate,
          task.progressPercent,
          task.updatedAt,
        ]
      );
      savedRow = updateRes.rows[0];
    } else {
      const insertRes = await client.query(
        `INSERT INTO tasks (
           id, project_id, assignee_id, created_by, title, description,
           status, priority, start_date, due_date, progress_percent,
           created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING *`,
        [
          task.id,
          task.projectId,
          task.assigneeId,
          task.createdBy,
          task.title,
          task.description,
          task.status,
          task.priority,
          task.startDate,
          task.dueDate,
          task.progressPercent,
          task.createdAt,
          task.updatedAt,
        ]
      );
      savedRow = insertRes.rows[0];
    }

    await client.query('COMMIT');
    const mapped = mapTaskRow(savedRow, null, workspaceId);
    mapped.project = linkedProject.name || mapped.project;
    if (fields.assignee) {
      mapped.assignee = fields.assignee;
    }
    return id
      ? ok(res, 'Task updated', mapped)
      : ok(res, 'Task created', mapped, 201);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[saveTask ERROR]', {
      code: err?.code,
      message: err?.message,
      detail: err?.detail,
      constraint: err?.constraint,
    });
    return mapPgTaskError(res, err, 'Failed to save task');
  } finally {
    client.release();
  }
}

export async function deleteTask(req, res) {
  try {
    const { id } = req.params;
    const workspaceId = getRequestedWorkspaceId(req);

    if (!hasDatabasePool(req)) {
      const tasksStore = getMemoryTasksMap(req);
      const existing = tasksStore.get(id);
      if (!existing) return fail(res, 404, 'Task not found');

      const taskWs = existing.workspaceId ?? existing.workspace_id ?? 'ws-default';
      if (String(taskWs) !== String(workspaceId)) {
        return fail(res, 404, 'Task not found');
      }

      tasksStore.delete(id);
      return ok(res, 'Task deleted', { id });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const isMember = await verifyWorkspaceMembership(req, client, workspaceId);
      if (!isMember) {
        await client.query('ROLLBACK');
        return fail(res, 403, 'Forbidden for this workspace');
      }

      const deletedRes = await client.query(
        `DELETE FROM tasks t
         USING projects p
         WHERE t.id = $1
           AND p.id = t.project_id
           AND p.workspace_id = $2
         RETURNING t.id`,
        [id, workspaceId]
      );
      if (deletedRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Task not found');
      }

      await client.query('COMMIT');
      return ok(res, 'Task deleted', { id });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return mapPgTaskError(res, err, 'Failed to delete task');
    } finally {
      client.release();
    }
  } catch (err) {
    return mapPgTaskError(res, err, 'Failed to delete task');
  }
}
