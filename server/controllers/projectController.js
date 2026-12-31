import { randomUUID } from 'node:crypto';
import { ok, fail } from '../validation.js';
import { sendList } from '../listQuery.js';
import { pool } from '../db.js';

const fallbackProjectsStore = new Map();
const fallbackTasksStore = new Map();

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

function getMemoryProjectsMap(req) {
  if (req?.app?.locals?.projects instanceof Map) {
    return req.app.locals.projects;
  }
  return fallbackProjectsStore;
}

function getMemoryTasksMap(req) {
  if (req?.app?.locals?.tasks instanceof Map) {
    return req.app.locals.tasks;
  }
  return fallbackTasksStore;
}

function normalizeDateValue(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function normalizeProgress(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.trunc(num)));
}

function isCompletedStatus(status) {
  return String(status || '').trim().toLowerCase() === 'completed';
}

function resolveProjectProgress(rawProgress, status, fallback = 0) {
  const effectiveFallback = isCompletedStatus(status) ? 100 : fallback;
  if (rawProgress === undefined || rawProgress === null || rawProgress === '') {
    return effectiveFallback;
  }
  return normalizeProgress(rawProgress, effectiveFallback);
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

function syncTaskProjectName(task, workspaceId, projectId, oldName, newName) {
  if (!task || typeof task !== 'object') return task;
  const taskWs = task.workspaceId ?? task.workspace_id ?? 'ws-default';
  if (String(taskWs) !== String(workspaceId)) return task;

  const matchesById =
    (task.projectId && task.projectId === projectId) ||
    (task.project_id && task.project_id === projectId);
  const matchesByName =
    oldName &&
    String(task.project || task.projectName || task.project_name || '').trim() ===
      oldName;

  if (!matchesById && !matchesByName) return task;

  return {
    ...task,
    workspaceId,
    projectId: task.projectId ?? projectId,
    project: newName,
    projectName: newName,
    project_name: newName,
  };
}

function mapProjectRow(row, fallbackWorkspaceId = 'ws-default') {
  if (!row) return null;
  const payload = row.data && typeof row.data === 'object' ? row.data : {};
  const status = row.status ?? payload.status ?? 'Active';
  const rawProgress = row.progress ?? payload.progress;

  return {
    id: row.id,
    workspaceId:
      row.workspace_id ??
      row.workspaceId ??
      payload.workspaceId ??
      fallbackWorkspaceId,
    ownerId: row.owner_id ?? row.ownerId ?? payload.ownerId ?? null,
    name: row.name ?? payload.name ?? '',
    category: row.category ?? payload.category ?? 'General',
    lead: row.lead ?? payload.lead ?? 'Unassigned',
    progress: resolveProjectProgress(rawProgress, status, 0),
    status,
    deadline: normalizeDateValue(
      row.target_end_date ?? row.deadline ?? payload.deadline ?? null
    ),
    startDate: normalizeDateValue(
      row.start_date ?? row.startDate ?? payload.startDate ?? null
    ),
    description: row.description ?? payload.description ?? '',
    createdAt: row.created_at ?? row.createdAt ?? payload.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? payload.updatedAt ?? null,
  };
}

function mapPgProjectError(res, err, fallbackMessage) {
  const code = err?.code;
  if (code === '23505') {
    return fail(res, 409, err?.detail || 'Project already exists');
  }
  if (code === '23503') {
    return fail(res, 400, err?.detail || 'Invalid reference');
  }
  if (code === '22P02' || code === '23502' || code === '23514' || code === '42703') {
    return fail(res, 400, err?.message || 'Invalid project input');
  }
  return fail(res, 500, err?.message || fallbackMessage);
}

export async function listProjects(req, res) {
  try {
    const workspaceId = getRequestedWorkspaceId(req);
    let items;

    if (!hasDatabasePool(req)) {
      const store = getMemoryProjectsMap(req);
      items = Array.from(store.values())
        .map((row) => mapProjectRow(row, workspaceId))
        .filter((p) => String(p.workspaceId) === String(workspaceId));
    } else {
      const isMember = await verifyWorkspaceMembership(req, pool, workspaceId);
      if (!isMember) {
        return fail(res, 403, 'Forbidden for this workspace');
      }

      const result = await pool.query(
        `SELECT * FROM projects
         WHERE workspace_id = $1
         ORDER BY updated_at DESC NULLS LAST, id DESC`,
        [workspaceId]
      );
      items = result.rows.map((row) => mapProjectRow(row, workspaceId));
    }

    return sendList(req, res, items, {
      message: 'Projects fetched',
      search: ['name', 'category', 'lead', 'description'],
      filters: ['status', 'category', 'lead'],
      sort: [
        'name',
        'category',
        'lead',
        'progress',
        'status',
        'deadline',
        'updatedAt',
      ],
    });
  } catch (err) {
    return mapPgProjectError(res, err, 'Failed to fetch projects');
  }
}

export async function getProject(req, res) {
  try {
    const workspaceId = getRequestedWorkspaceId(req);

    if (!hasDatabasePool(req)) {
      const store = getMemoryProjectsMap(req);
      const raw = store.get(req.params.id);
      const project = mapProjectRow(raw, workspaceId);
      if (!project || String(project.workspaceId) !== String(workspaceId)) {
        return fail(res, 404, 'Project not found');
      }
      return ok(res, 'Project fetched', project);
    }

    const isMember = await verifyWorkspaceMembership(req, pool, workspaceId);
    if (!isMember) {
      return fail(res, 403, 'Forbidden for this workspace');
    }

    const result = await pool.query(
      `SELECT * FROM projects WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
      [req.params.id, workspaceId]
    );
    const project = mapProjectRow(result.rows[0], workspaceId);
    if (!project) return fail(res, 404, 'Project not found');
    return ok(res, 'Project fetched', project);
  } catch (err) {
    return mapPgProjectError(res, err, 'Failed to fetch project');
  }
}

export async function saveProject(req, res) {
  const { id } = req.params;
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const workspaceId = getRequestedWorkspaceId(req, body);

  const headerWs = String(req.headers?.['x-workspace-id'] || '').trim();
  const bodyWs = String(body.workspaceId || body.workspace_id || '').trim();
  if ((headerWs && headerWs !== workspaceId) || (bodyWs && bodyWs !== workspaceId)) {
    return fail(res, 403, 'Workspace mismatch');
  }

  if (!hasDatabasePool(req)) {
    try {
      const store = getMemoryProjectsMap(req);
      let current = null;

      if (id) {
        current = mapProjectRow(store.get(id), workspaceId);
        if (!current || String(current.workspaceId) !== String(workspaceId)) {
          return fail(res, 404, 'Project not found');
        }
      }

      const name =
        body.name !== undefined ? String(body.name).trim() : current?.name ?? '';
      if (!name) {
        return fail(res, 400, 'Project name is required');
      }

      const projectId = id || randomUUID();
      const nowIso = new Date().toISOString();
      const status =
        body.status !== undefined
          ? String(body.status).trim() || 'Active'
          : current?.status ?? 'Active';

      const project = {
        id: projectId,
        workspaceId,
        ownerId: getUserId(req) ?? current?.ownerId ?? null,
        name,
        category:
          body.category !== undefined
            ? String(body.category).trim() || 'General'
            : current?.category ?? 'General',
        lead:
          body.lead !== undefined
            ? String(body.lead).trim() || 'Unassigned'
            : current?.lead ?? 'Unassigned',
        progress: resolveProjectProgress(
          body.progress,
          status,
          current?.progress ?? 0
        ),
        status,
        startDate:
          body.startDate !== undefined || body.start_date !== undefined
            ? normalizeDateValue(body.startDate ?? body.start_date)
            : normalizeDateValue(current?.startDate ?? null),
        deadline:
          body.deadline !== undefined || body.target_end_date !== undefined
            ? normalizeDateValue(body.deadline ?? body.target_end_date)
            : normalizeDateValue(current?.deadline ?? null),
        description:
          body.description !== undefined
            ? String(body.description)
            : current?.description ?? '',
        createdAt: current?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      store.set(projectId, project);

      if (id && current && current.name !== project.name) {
        const tasksStore = getMemoryTasksMap(req);
        for (const [taskId, task] of tasksStore.entries()) {
          const updatedTask = syncTaskProjectName(
            task,
            workspaceId,
            projectId,
            current.name,
            project.name
          );
          if (updatedTask !== task) {
            tasksStore.set(taskId, updatedTask);
          }
        }
      }

      return id
        ? ok(res, 'Project updated', project)
        : ok(res, 'Project created', project, 201);
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to save project');
    }
  }

  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');

    const isMember = await verifyWorkspaceMembership(req, client, workspaceId);
    if (!isMember) {
      await client.query('ROLLBACK');
      return fail(res, 403, 'Forbidden for this workspace');
    }

    let current = null;
    if (id) {
      const existingRes = await client.query(
        `SELECT * FROM projects WHERE id = $1 AND workspace_id = $2 LIMIT 1`,
        [id, workspaceId]
      );
      current = mapProjectRow(existingRes.rows[0], workspaceId);
      if (!current) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Project not found');
      }
    }

    const name =
      body.name !== undefined ? String(body.name).trim() : current?.name ?? '';
    if (!name) {
      await client.query('ROLLBACK');
      return fail(res, 400, 'Project name is required');
    }

    const projectId = id || randomUUID();
    const nowIso = new Date().toISOString();
    const ownerId = getUserId(req) ?? current?.ownerId ?? null;
    const status =
      body.status !== undefined
        ? String(body.status).trim() || 'Active'
        : current?.status ?? 'Active';

    const project = {
      id: projectId,
      workspaceId,
      ownerId,
      name,
      category:
        body.category !== undefined
          ? String(body.category).trim() || 'General'
          : current?.category ?? 'General',
      lead:
        body.lead !== undefined
          ? String(body.lead).trim() || 'Unassigned'
          : current?.lead ?? 'Unassigned',
      progress: resolveProjectProgress(
        body.progress,
        status,
        current?.progress ?? 0
      ),
      status,
      startDate:
        body.startDate !== undefined || body.start_date !== undefined
          ? normalizeDateValue(body.startDate ?? body.start_date)
          : normalizeDateValue(current?.startDate ?? null),
      deadline:
        body.deadline !== undefined || body.target_end_date !== undefined
          ? normalizeDateValue(body.deadline ?? body.target_end_date)
          : normalizeDateValue(current?.deadline ?? null),
      description:
        body.description !== undefined
          ? String(body.description)
          : current?.description ?? '',
      createdAt: current?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    let savedRow;
    if (id) {
      const updateRes = await client.query(
        `UPDATE projects
         SET name = $3,
             description = $4,
             status = $5,
             progress = $6,
             start_date = $7,
             target_end_date = $8,
             updated_at = $9
         WHERE id = $1 AND workspace_id = $2
         RETURNING *`,
        [
          project.id,
          workspaceId,
          project.name,
          project.description,
          project.status,
          project.progress,
          project.startDate,
          project.deadline,
          project.updatedAt,
        ]
      );
      savedRow = updateRes.rows[0];

      if (current && current.name !== project.name) {
        await client.query(
          `UPDATE tasks
           SET updated_at = NOW()
           WHERE project_id = $1`,
          [project.id]
        );
      }
    } else {
      const insertRes = await client.query(
        `INSERT INTO projects (
           id, workspace_id, owner_id, name, description, status,
           progress, start_date, target_end_date, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          project.id,
          workspaceId,
          project.ownerId,
          project.name,
          project.description,
          project.status,
          project.progress,
          project.startDate,
          project.deadline,
          project.createdAt,
          project.updatedAt,
        ]
      );
      savedRow = insertRes.rows[0];
    }

    await client.query('COMMIT');
    const mapped = mapProjectRow(savedRow, workspaceId);
    mapped.category = project.category;
    mapped.lead = project.lead;
    mapped.progress = normalizeProgress(savedRow?.progress, project.progress);
    return id
      ? ok(res, 'Project updated', mapped)
      : ok(res, 'Project created', mapped, 201);
  } catch (err) {
    if (client) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('[saveProject ERROR]', {
      code: err?.code,
      message: err?.message,
      detail: err?.detail,
      constraint: err?.constraint,
    });
    return mapPgProjectError(res, err, 'Failed to save project');
  } finally {
    if (client) {
      client.release();
    }
  }
}

export async function deleteProject(req, res) {
  try {
    const { id } = req.params;
    const workspaceId = getRequestedWorkspaceId(req);

    if (!hasDatabasePool(req)) {
      const store = getMemoryProjectsMap(req);
      const existing = store.get(id);
      if (
        !existing ||
        String(existing.workspaceId ?? existing.workspace_id ?? 'ws-default') !==
          String(workspaceId)
      ) {
        return fail(res, 404, 'Project not found');
      }
      store.delete(id);

      const tasksStore = getMemoryTasksMap(req);
      for (const [taskId, task] of tasksStore.entries()) {
        const taskProjectId = task?.projectId ?? task?.project_id;
        const taskWs = task?.workspaceId ?? task?.workspace_id ?? 'ws-default';
        if (taskProjectId === id && String(taskWs) === String(workspaceId)) {
          tasksStore.delete(taskId);
        }
      }

      return ok(res, 'Project deleted', { id });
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
        `DELETE FROM projects WHERE id = $1 AND workspace_id = $2 RETURNING id`,
        [id, workspaceId]
      );
      if (deletedRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Project not found');
      }

      await client.query(
        `DELETE FROM tasks WHERE project_id = $1`,
        [id]
      );

      await client.query('COMMIT');
      return ok(res, 'Project deleted', { id });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return mapPgProjectError(res, err, 'Failed to delete project');
    } finally {
      client.release();
    }
  } catch (err) {
    return mapPgProjectError(res, err, 'Failed to delete project');
  }
}
