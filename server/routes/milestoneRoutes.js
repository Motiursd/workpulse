import { Router } from 'express';
import { query } from '../db.js';
import {
  getUserId,
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_STATUSES = ['planned', 'in_progress', 'completed', 'at_risk'];
const milestoneStore = new Map();

function getStoreKey(workspaceId, projectId) {
  return `${String(workspaceId)}::${String(projectId)}`;
}

function getProjectMilestones(workspaceId, projectId) {
  const key = getStoreKey(workspaceId, projectId);
  if (!milestoneStore.has(key)) {
    milestoneStore.set(key, []);
  }
  return milestoneStore.get(key);
}

function validateIds(req, res, next) {
  const projectId = String(req.params?.projectId || '').trim();
  if (!projectId || projectId.length > 120) {
    return res.status(400).json({ error: 'Invalid project id.' });
  }
  if (req.params?.milestoneId !== undefined) {
    const milestoneId = String(req.params.milestoneId || '').trim();
    if (!milestoneId || milestoneId.length > 120) {
      return res.status(400).json({ error: 'Invalid milestone id.' });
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

    const list = getProjectMilestones(req.workspaceId, projectId)
      .slice()
      .sort((a, b) => new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime());

    return res.json({ workspaceId: req.workspaceId, data: list });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireWorkspacePermission('projects:write'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const targetDate = String(req.body?.targetDate ?? req.body?.target_date ?? '').trim();
    const status = String(req.body?.status || 'planned').trim();

    if (!title || !targetDate || Number.isNaN(Date.parse(targetDate))) {
      return res.status(400).json({ error: 'Valid title and targetDate are required.' });
    }
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid milestone status.' });
    }

    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectMilestones(req.workspaceId, projectId);
    const nowIso = new Date().toISOString();
    const record = {
      id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workspaceId: String(req.workspaceId),
      projectId,
      ownerId: getUserId(req.user),
      title,
      description,
      targetDate: new Date(targetDate).toISOString(),
      status,
      completedAt: status === 'completed' ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    list.push(record);
    return res.status(201).json({ data: record });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:milestoneId', requireWorkspacePermission('projects:write'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const milestoneId = String(req.params.milestoneId).trim();

    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectMilestones(req.workspaceId, projectId);
    const target = list.find((m) => m.id === milestoneId);
    if (!target) {
      return res.status(404).json({ error: 'Milestone not found.' });
    }

    if (req.body?.title !== undefined) {
      const nextTitle = String(req.body.title).trim();
      if (!nextTitle) {
        return res.status(400).json({ error: 'Title cannot be empty.' });
      }
      target.title = nextTitle;
    }

    if (req.body?.description !== undefined) {
      target.description = String(req.body.description).trim();
    }

    if (req.body?.targetDate !== undefined || req.body?.target_date !== undefined) {
      const nextDate = String(req.body.targetDate ?? req.body.target_date ?? '').trim();
      if (!nextDate || Number.isNaN(Date.parse(nextDate))) {
        return res.status(400).json({ error: 'Invalid targetDate.' });
      }
      target.targetDate = new Date(nextDate).toISOString();
    }

    if (req.body?.status !== undefined) {
      const nextStatus = String(req.body.status).trim();
      if (!ALLOWED_STATUSES.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid milestone status.' });
      }
      target.status = nextStatus;
      target.completedAt = nextStatus === 'completed' ? new Date().toISOString() : null;
    }

    target.updatedAt = new Date().toISOString();
    return res.json({ data: target });
  } catch (err) {
    return next(err);
  }
});

router.delete(
  '/:milestoneId',
  requireWorkspacePermission('projects:delete'),
  async (req, res, next) => {
    try {
      const projectId = String(req.params.projectId).trim();
      const milestoneId = String(req.params.milestoneId).trim();

      const projectCheck = await verifyProjectWorkspace(req, projectId);
      if (!projectCheck.ok) {
        return res.status(projectCheck.status).json({ error: projectCheck.error });
      }

      const list = getProjectMilestones(req.workspaceId, projectId);
      const idx = list.findIndex((m) => m.id === milestoneId);
      if (idx === -1) {
        return res.status(404).json({ error: 'Milestone not found.' });
      }

      const [removed] = list.splice(idx, 1);
      return res.json({ data: removed });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
