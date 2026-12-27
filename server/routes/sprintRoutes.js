import { Router } from 'express';
import { query } from '../db.js';
import {
  getUserId,
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_STATUSES = ['planned', 'active', 'completed', 'cancelled'];
const sprintStore = new Map();

function getStoreKey(workspaceId, projectId) {
  return `${String(workspaceId)}::${String(projectId)}`;
}

function getProjectSprints(workspaceId, projectId) {
  const key = getStoreKey(workspaceId, projectId);
  if (!sprintStore.has(key)) {
    sprintStore.set(key, []);
  }
  return sprintStore.get(key);
}

function validateIds(req, res, next) {
  const projectId = String(req.params?.projectId || '').trim();
  if (!projectId || projectId.length > 120) {
    return res.status(400).json({ error: 'Invalid project id.' });
  }
  if (req.params?.sprintId !== undefined) {
    const sprintId = String(req.params.sprintId || '').trim();
    if (!sprintId || sprintId.length > 120) {
      return res.status(400).json({ error: 'Invalid sprint id.' });
    }
  }
  if (req.params?.taskId !== undefined) {
    const taskId = String(req.params.taskId || '').trim();
    if (!taskId || taskId.length > 120) {
      return res.status(400).json({ error: 'Invalid task id.' });
    }
  }
  return next();
}

async function verifyProjectWorkspace(req, projectId) {
  try {
    const res = await query(
      `SELECT id, workspace_id
       FROM projects
       WHERE id::text = $1::text
       LIMIT 1`,
      [String(projectId)]
    );

    if (res.rowCount === 0) {
      return { ok: true, missingInDb: true };
    }

    const row = res.rows[0];
    if (row.workspace_id && String(row.workspace_id) !== String(req.workspaceId)) {
      return { ok: false, status: 403, error: 'Project does not belong to this workspace.' };
    }

    return { ok: true, missingInDb: false };
  } catch (err) {
    if (err?.code === '42P01' || err?.code === '42703') {
      return { ok: true, missingInDb: true };
    }
    throw err;
  }
}

router.use(requireAuth, requireWorkspaceMember({ minRole: 'viewer' }), validateIds);

router.get('/', requireWorkspacePermission('projects:read'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectSprints(req.workspaceId, projectId);
    return res.json({ workspaceId: req.workspaceId, data: list });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireWorkspacePermission('projects:write'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const name = String(req.body?.name || '').trim();
    const goal = String(req.body?.goal || '').trim();
    const startDate = String(req.body?.startDate ?? req.body?.start_date ?? '').trim();
    const endDate = String(req.body?.endDate ?? req.body?.end_date ?? '').trim();
    const capacityPoints = Math.max(
      0,
      Number.parseInt(req.body?.capacityPoints ?? req.body?.capacity_points ?? '0', 10) || 0
    );

    if (
      !name ||
      !startDate ||
      !endDate ||
      Number.isNaN(Date.parse(startDate)) ||
      Number.isNaN(Date.parse(endDate))
    ) {
      return res.status(400).json({ error: 'Valid name, startDate, and endDate are required.' });
    }
    if (new Date(endDate).getTime() < new Date(startDate).getTime()) {
      return res.status(400).json({ error: 'endDate cannot be earlier than startDate.' });
    }

    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectSprints(req.workspaceId, projectId);
    const nowIso = new Date().toISOString();
    const record = {
      id: `spr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workspaceId: String(req.workspaceId),
      projectId,
      createdBy: getUserId(req.user),
      name,
      goal,
      status: 'planned',
      startDate: new Date(startDate).toISOString(),
      endDate: new Date(endDate).toISOString(),
      capacityPoints,
      tasks: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    list.push(record);
    return res.status(201).json({ data: record });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:sprintId', requireWorkspacePermission('projects:write'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const sprintId = String(req.params.sprintId).trim();

    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectSprints(req.workspaceId, projectId);
    const target = list.find((s) => s.id === sprintId);
    if (!target) {
      return res.status(404).json({ error: 'Sprint not found.' });
    }

    if (req.body?.name !== undefined) {
      const nextName = String(req.body.name).trim();
      if (!nextName) return res.status(400).json({ error: 'Name cannot be empty.' });
      target.name = nextName;
    }

    if (req.body?.goal !== undefined) {
      target.goal = String(req.body.goal).trim();
    }

    if (req.body?.status !== undefined) {
      const nextStatus = String(req.body.status).trim();
      if (!ALLOWED_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid sprint status.' });
      }
      target.status = nextStatus;
    }

    if (req.body?.capacityPoints !== undefined || req.body?.capacity_points !== undefined) {
      const nextCap = Number.parseInt(req.body.capacityPoints ?? req.body.capacity_points, 10);
      if (!Number.isNaN(nextCap) && nextCap >= 0) {
        target.capacityPoints = nextCap;
      }
    }

    target.updatedAt = new Date().toISOString();
    return res.json({ data: target });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/:sprintId/tasks',
  requireWorkspacePermission('tasks:write'),
  async (req, res, next) => {
    try {
      const projectId = String(req.params.projectId).trim();
      const sprintId = String(req.params.sprintId).trim();
      const taskId = String(req.body?.taskId ?? req.body?.task_id ?? '').trim();
      const storyPoints = Math.max(
        0,
        Number.parseInt(req.body?.storyPoints ?? req.body?.story_points ?? '0', 10) || 0
      );

      if (!taskId) {
        return res.status(400).json({ error: 'taskId is required.' });
      }

      const projectCheck = await verifyProjectWorkspace(req, projectId);
      if (!projectCheck.ok) {
        return res.status(projectCheck.status).json({ error: projectCheck.error });
      }

      const list = getProjectSprints(req.workspaceId, projectId);
      const target = list.find((s) => s.id === sprintId);
      if (!target) {
        return res.status(404).json({ error: 'Sprint not found.' });
      }

      const existing = target.tasks.find((t) => t.taskId === taskId);
      if (existing) {
        existing.storyPoints = storyPoints;
      } else {
        target.tasks.push({ taskId, storyPoints, addedAt: new Date().toISOString() });
      }

      target.updatedAt = new Date().toISOString();
      return res.status(201).json({ data: target });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/:sprintId/tasks/:taskId',
  requireWorkspacePermission('tasks:delete'),
  async (req, res, next) => {
    try {
      const projectId = String(req.params.projectId).trim();
      const sprintId = String(req.params.sprintId).trim();
      const taskId = String(req.params.taskId).trim();

      const projectCheck = await verifyProjectWorkspace(req, projectId);
      if (!projectCheck.ok) {
        return res.status(projectCheck.status).json({ error: projectCheck.error });
      }

      const list = getProjectSprints(req.workspaceId, projectId);
      const target = list.find((s) => s.id === sprintId);
      if (!target) {
        return res.status(404).json({ error: 'Sprint not found.' });
      }

      target.tasks = target.tasks.filter((t) => t.taskId !== taskId);
      target.updatedAt = new Date().toISOString();
      return res.json({ data: target });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
