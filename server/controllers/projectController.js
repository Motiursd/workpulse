import { randomUUID } from 'node:crypto';
import { ok, fail } from '../management.js';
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

function normalizeDeadline(val) {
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

function getWorkspaceId(req) {
  return (
    req.user?.workspaceId ||
    req.user?.workspace_id ||
    req.headers?.['x-workspace-id'] ||
    'ws-default'
  );
}

function syncTaskProjectName(task, projectId, oldName, newName) {
  if (!task || typeof task !== 'object') return task;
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
    projectId: task.projectId ?? projectId,
    project: newName,
    projectName: newName,
    project_name: newName,
  };
}

function mapProjectRow(row, fallbackWorkspaceId = 'ws-default') {
  if (!row) return null;
  const payload = row.data && typeof row.data === 'object' ? row.data : {};
  const status = row.status ?? payload.status ?? 'In Progress';
  const rawProgress = row.progress ?? payload.progress;

  return {
    id: row.id,
    workspaceId:
      row.workspace_id ??
      row.workspaceId ??
      payload.workspaceId ??
      fallbackWorkspaceId,
    name: row.name ?? payload.name ?? '',
    category: row.category ?? payload.category ?? 'General',
    lead: row.lead ?? payload.lead ?? 'Unassigned',
    progress: resolveProjectProgress(rawProgress, status, 0),
    status,
    deadline: normalizeDeadline(row.deadline ?? payload.deadline ?? null),
    description: row.description ?? payload.description ?? '',
    createdAt: row.created_at ?? row.createdAt ?? payload.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? payload.updatedAt ?? null,
  };
}

export async function listProjects(req, res) {
  try {
    const workspaceId = getWorkspaceId(req);
    let items;

    if (!hasDatabasePool(req)) {
      const store = getMemoryProjectsMap(req);
      items = Array.from(store.values()).map((row) =>
        mapProjectRow(row, workspaceId)
      );
    } else {
      const result = await pool.query(
        `SELECT * FROM projects
         ORDER BY updated_at DESC NULLS LAST, id DESC`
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
    return fail(res, 500, err?.message || 'Failed to fetch projects');
  }
}

export async function getProject(req, res) {
  try {
    const workspaceId = getWorkspaceId(req);

    if (!hasDatabasePool(req)) {
      const store = getMemoryProjectsMap(req);
      const raw = store.get(req.params.id);
      if (!raw) return fail(res, 404, 'Project not found');
      return ok(res, 'Project fetched', mapProjectRow(raw, workspaceId));
    }

    const result = await pool.query(
      `SELECT * FROM projects WHERE id = $1 LIMIT 1`,
      [req.params.id]
    );
    const project = mapProjectRow(result.rows[0], workspaceId);
    if (!project) return fail(res, 404, 'Project not found');
    return ok(res, 'Project fetched', project);
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to fetch project');
  }
}

export async function saveProject(req, res) {
  const { id } = req.params;
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const workspaceId = getWorkspaceId(req);

  if (!hasDatabasePool(req)) {
    try {
      const store = getMemoryProjectsMap(req);
      let current = null;

      if (id) {
        current = mapProjectRow(store.get(id), workspaceId);
        if (!current) {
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
          ? String(body.status).trim() || 'In Progress'
          : current?.status ?? 'In Progress';

      const project = {
        id: projectId,
        workspaceId:
          body.workspaceId ??
          body.workspace_id ??
          current?.workspaceId ??
          workspaceId,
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
        deadline:
          body.deadline !== undefined
            ? normalizeDeadline(body.deadline)
            : normalizeDeadline(current?.deadline ?? null),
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

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let current = null;
    if (id) {
      const existingRes = await client.query(
        `SELECT * FROM projects WHERE id = $1 LIMIT 1`,
        [id]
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
    const status =
      body.status !== undefined
        ? String(body.status).trim() || 'In Progress'
        : current?.status ?? 'In Progress';

    const project = {
      id: projectId,
      workspaceId:
        body.workspaceId ??
        body.workspace_id ??
        current?.workspaceId ??
        workspaceId,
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
      deadline:
        body.deadline !== undefined
          ? normalizeDeadline(body.deadline)
          : normalizeDeadline(current?.deadline ?? null),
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
         SET workspace_id = $2,
             name = $3,
             category = $4,
             lead = $5,
             progress = $6,
             status = $7,
             deadline = $8,
             description = $9,
             updated_at = $10
         WHERE id = $1
         RETURNING *`,
        [
          project.id,
          project.workspaceId,
          project.name,
          project.category,
          project.lead,
          project.progress,
          project.status,
          project.deadline,
          project.description,
          project.updatedAt,
        ]
      );
      savedRow = updateRes.rows[0];

      if (current && current.name !== project.name) {
        await client.query(
          `UPDATE tasks
           SET project = $1
           WHERE project_id = $2
              OR LOWER(COALESCE(project, '')) = LOWER($3)`,
          [project.name, project.id, current.name]
        );
      }
    } else {
      const insertRes = await client.query(
        `INSERT INTO projects (
           id, workspace_id, name, category, lead, progress,
           status, deadline, description, created_at, updated_at
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          project.id,
          project.workspaceId,
          project.name,
          project.category,
          project.lead,
          project.progress,
          project.status,
          project.deadline,
          project.description,
          project.createdAt,
          project.updatedAt,
        ]
      );
      savedRow = insertRes.rows[0];
    }

    await client.query('COMMIT');
    return id
      ? ok(res, 'Project updated', mapProjectRow(savedRow, workspaceId))
      : ok(res, 'Project created', mapProjectRow(savedRow, workspaceId), 201);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return fail(res, 500, err?.message || 'Failed to save project');
  } finally {
    client.release();
  }
}

export async function deleteProject(req, res) {
  try {
    const { id } = req.params;

    if (!hasDatabasePool(req)) {
      const store = getMemoryProjectsMap(req);
      if (!store.has(id)) {
        return fail(res, 404, 'Project not found');
      }
      store.delete(id);

      const tasksStore = getMemoryTasksMap(req);
      for (const [taskId, task] of tasksStore.entries()) {
        const taskProjectId = task?.projectId ?? task?.project_id;
        if (taskProjectId === id) {
          tasksStore.delete(taskId);
        }
      }

      return ok(res, 'Project deleted', { id });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const deletedRes = await client.query(
        `DELETE FROM projects WHERE id = $1 RETURNING id`,
        [id]
      );
      if (deletedRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return fail(res, 404, 'Project not found');
      }
      await client.query(`DELETE FROM tasks WHERE project_id = $1`, [id]);
      await client.query('COMMIT');
      return ok(res, 'Project deleted', { id });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return fail(res, 500, err?.message || 'Failed to delete project');
    } finally {
      client.release();
    }
  } catch (err) {
    return fail(res, 500, err?.message || 'Failed to delete project');
  }
}