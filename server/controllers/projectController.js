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

function computeProjectHealth(project, tasks = [], nowMs = Date.now()) {
  const projectTasks = Array.isArray(tasks) ? tasks : [];
  const totalTasks = projectTasks.length;

  let completedTasks = 0;
  let blockedTasks = 0;
  let overdueTasks = 0;
  const openAssigneeCounts = new Map();

  for (const t of projectTasks) {
    const status = String(t?.status || '').trim().toLowerCase();
    const isDone = status === 'done' || status === 'completed' || status === 'closed';
    const isBlocked =
      status === 'blocked' || status === 'stuck' || Boolean(t?.blocked);

    if (isDone) completedTasks += 1;
    if (isBlocked) blockedTasks += 1;

    const rawDue = t?.due_date ?? t?.dueDate ?? t?.deadline ?? null;
    if (!isDone && rawDue) {
      const dueMs = new Date(rawDue).getTime();
      if (Number.isFinite(dueMs) && dueMs < nowMs) {
        overdueTasks += 1;
      }
    }

    if (!isDone) {
      const owner = String(
        t?.assignee || t?.assignee_email || t?.user_email || 'unassigned'
      )
        .trim()
        .toLowerCase();
      openAssigneeCounts.set(owner, (openAssigneeCounts.get(owner) || 0) + 1);
    }
  }

  const progress =
    totalTasks > 0
      ? Math.round((completedTasks / totalTasks) * 100)
      : normalizeProgress(project?.progress, 0);

  let score = 100;
  const factors = [];

  if (totalTasks > 0 && completedTasks === 0 && progress === 0) {
    score -= 10;
    factors.push({ key: 'no_progress', label: 'No completed tasks yet', delta: -10 });
  }

  if (overdueTasks > 0) {
    const penalty = Math.min(35, overdueTasks * 10);
    score -= penalty;
    factors.push({
      key: 'overdue',
      label: `${overdueTasks} overdue task${overdueTasks > 1 ? 's' : ''}`,
      delta: -penalty,
    });
  }

  if (blockedTasks > 0) {
    const penalty = Math.min(30, blockedTasks * 12);
    score -= penalty;
    factors.push({
      key: 'blocked',
      label: `${blockedTasks} blocked task${blockedTasks > 1 ? 's' : ''}`,
      delta: -penalty,
    });
  }

  const rawDeadline = project?.deadline ?? null;
  if (rawDeadline) {
    const dueMs = new Date(rawDeadline).getTime();
    if (Number.isFinite(dueMs)) {
      const daysLeft = Math.ceil((dueMs - nowMs) / (1000 * 60 * 60 * 24));
      if (daysLeft < 0 && progress < 100) {
        score -= 25;
        factors.push({
          key: 'deadline_passed',
          label: `Deadline passed ${Math.abs(daysLeft)}d ago`,
          delta: -25,
        });
      } else if (daysLeft <= 7 && progress < 70) {
        score -= 15;
        factors.push({
          key: 'deadline_tight',
          label: `Due in ${daysLeft}d with ${progress}% progress`,
          delta: -15,
        });
      }
    }
  }

  const openTasksCount = totalTasks - completedTasks;
  if (openTasksCount >= 3 && openAssigneeCounts.size > 0) {
    const maxLoad = Math.max(...openAssigneeCounts.values());
    if (maxLoad / openTasksCount > 0.7) {
      score -= 10;
      factors.push({
        key: 'workload_skew',
        label: 'Open tasks heavily concentrated on one member',
        delta: -10,
      });
    }
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const status =
    finalScore >= 75 ? 'Healthy' : finalScore >= 45 ? 'At Risk' : 'Critical';

  return {
    score: finalScore,
    status,
    progress,
    metrics: {
      totalTasks,
      completedTasks,
      blockedTasks,
      overdueTasks,
    },
    factors,
  };
}

async function fetchTasksByProjectIds(req, projectIds = []) {
  const uniqueIds = Array.from(
    new Set(projectIds.map((id) => String(id || '').trim()).filter(Boolean))
  );
  const grouped = new Map(uniqueIds.map((id) => [id, []]));
  if (uniqueIds.length === 0) return grouped;

  if (!hasDatabasePool(req)) {
    const store = getMemoryTasksMap(req);
    for (const task of store.values()) {
      const pid = String(task?.projectId ?? task?.project_id ?? '').trim();
      if (grouped.has(pid)) {
        grouped.get(pid).push(task);
      }
    }
    return grouped;
  }

  try {
    const res = await pool.query(
      `SELECT id, project_id, status, due_date, assignee
       FROM tasks
       WHERE project_id::text = ANY($1::text[])`,
      [uniqueIds]
    );
    for (const row of res.rows || []) {
      const pid = String(row.project_id || '').trim();
      if (grouped.has(pid)) {
        grouped.get(pid).push(row);
      }
    }
  } catch (err) {
    if (err?.code !== '42P01' && err?.code !== '42703') {
      return grouped;
    }
  }

  return grouped;
}

function mapProjectRow(row, fallbackWorkspaceId = 'ws-default', tasks = []) {
  if (!row) return null;
  const payload = row.data && typeof row.data === 'object' ? row.data : {};
  const status = row.status ?? payload.status ?? 'Active';
  const rawProgress = row.progress ?? payload.progress;

  const project = {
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

  project.health = computeProjectHealth(project, tasks);
  return project;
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
    let rawRows;

    if (!hasDatabasePool(req)) {
      const store = getMemoryProjectsMap(req);
      rawRows = Array.from(store.values()).filter(
        (row) =>
          String(
            row?.workspaceId ?? row?.workspace_id ?? workspaceId
          ) === String(workspaceId)
      );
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
      rawRows = result.rows;
    }

    let tasksByProject = new Map();
    try {
      tasksByProject = await fetchTasksByProjectIds(
        req,
        rawRows.map((r) => r?.id)
      );
    } catch {
      tasksByProject = new Map();
    }

    const items = rawRows.map((row) =>
      mapProjectRow(row, workspaceId, tasksByProject.get(String(row?.id)) || [])
    );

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
      if (
        !raw ||
        String(raw?.workspaceId ?? raw?.workspace_id ?? workspaceId) !==
          String(workspaceId)
      ) {
        return fail(res, 404, 'Project not found');
      }
      let tasks = [];
      try {
        const tasksByProject = await fetchTasksByProjectIds(req, [raw.id]);
        tasks = tasksByProject.get(String(raw.id)) || [];
      } catch {
        tasks = [];
      }
      const project = mapProjectRow(raw, workspaceId, tasks);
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
    const row = result.rows[0];
    if (!row) return fail(res, 404, 'Project not found');

    let tasks = [];
    try {
      const tasksByProject = await fetchTasksByProjectIds(req, [row.id]);
      tasks = tasksByProject.get(String(row.id)) || [];
    } catch {
      tasks = [];
    }
    const project = mapProjectRow(row, workspaceId, tasks);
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

      let tasks = [];
      try {
        const tasksByProject = await fetchTasksByProjectIds(req, [projectId]);
        tasks = tasksByProject.get(projectId) || [];
      } catch {
        tasks = [];
      }
      const withHealth = {
        ...project,
        health: computeProjectHealth(project, tasks),
      };

      return id
        ? ok(res, 'Project updated', withHealth)
        : ok(res, 'Project created', withHealth, 201);
    } catch (err) {
      return fail(res, 500, err?.message || 'Failed to save project');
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
    let tasks = [];
    try {
      const tasksByProject = await fetchTasksByProjectIds(req, [savedRow?.id]);
      tasks = tasksByProject.get(String(savedRow?.id)) || [];
    } catch {
      tasks = [];
    }
    const mapped = mapProjectRow(savedRow, workspaceId, tasks);
    mapped.category = project.category;
    mapped.lead = project.lead;
    mapped.progress = normalizeProgress(savedRow?.progress, project.progress);
    return id
      ? ok(res, 'Project updated', mapped)
      : ok(res, 'Project created', mapped, 201);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[saveProject ERROR]', {
      code: err?.code,
      message: err?.message,
      detail: err?.detail,
      constraint: err?.constraint,
    });
    return mapPgProjectError(res, err, 'Failed to save project');
  } finally {
    client.release();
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

