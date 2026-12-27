import { Router } from 'express';
import { query } from '../../db.js';
import {
  getUserId,
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_FREQUENCIES = ['daily', 'weekly', 'biweekly', 'monthly', 'custom'];
const recurringStore = new Map();

function getStoreKey(workspaceId, projectId) {
  return `${String(workspaceId)}::${String(projectId)}`;
}

function getProjectRules(workspaceId, projectId) {
  const key = getStoreKey(workspaceId, projectId);
  if (!recurringStore.has(key)) {
    recurringStore.set(key, []);
  }
  return recurringStore.get(key);
}

function advanceDate(isoDate, frequency, intervalValue) {
  const date = new Date(isoDate);
  const step = Math.max(1, Number.parseInt(intervalValue, 10) || 1);
  if (frequency === 'daily') {
    date.setUTCDate(date.getUTCDate() + step);
  } else if (frequency === 'weekly') {
    date.setUTCDate(date.getUTCDate() + 7 * step);
  } else if (frequency === 'biweekly') {
    date.setUTCDate(date.getUTCDate() + 14 * step);
  } else if (frequency === 'monthly') {
    date.setUTCMonth(date.getUTCMonth() + step);
  } else {
    date.setUTCDate(date.getUTCDate() + step);
  }
  return date.toISOString();
}

function validateIds(req, res, next) {
  const projectId = String(req.params?.projectId || '').trim();
  if (!projectId || projectId.length > 120) {
    return res.status(400).json({ error: 'Invalid project id.' });
  }
  if (req.params?.ruleId !== undefined) {
    const ruleId = String(req.params.ruleId || '').trim();
    if (!ruleId || ruleId.length > 120) {
      return res.status(400).json({ error: 'Invalid rule id.' });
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

router.get('/', requireWorkspacePermission('tasks:read'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    return res.json({
      workspaceId: req.workspaceId,
      data: getProjectRules(req.workspaceId, projectId),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireWorkspacePermission('tasks:write'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const frequency = String(req.body?.frequency || 'weekly').trim();
    const intervalValue = Math.max(
      1,
      Number.parseInt(req.body?.intervalValue ?? req.body?.interval_value ?? '1', 10) || 1
    );
    const daysOfWeek = String(req.body?.daysOfWeek ?? req.body?.days_of_week ?? '').trim();
    const nextRunAt = String(req.body?.nextRunAt ?? req.body?.next_run_at ?? '').trim();

    if (!title || !nextRunAt || Number.isNaN(Date.parse(nextRunAt))) {
      return res.status(400).json({ error: 'Valid title and nextRunAt are required.' });
    }
    if (!ALLOWED_FREQUENCIES.includes(frequency)) {
      return res.status(400).json({ error: 'Invalid recurrence frequency.' });
    }

    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectRules(req.workspaceId, projectId);
    const nowIso = new Date().toISOString();
    const record = {
      id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      workspaceId: String(req.workspaceId),
      projectId,
      createdBy: getUserId(req.user),
      title,
      description,
      frequency,
      intervalValue,
      daysOfWeek,
      nextRunAt: new Date(nextRunAt).toISOString(),
      lastRunAt: null,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    list.push(record);
    return res.status(201).json({ data: record });
  } catch (err) {
    return next(err);
  }
});

router.post('/:ruleId/trigger', requireWorkspacePermission('tasks:write'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const ruleId = String(req.params.ruleId).trim();

    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectRules(req.workspaceId, projectId);
    const target = list.find((r) => r.id === ruleId);
    if (!target) {
      return res.status(404).json({ error: 'Recurring rule not found.' });
    }

    const nowIso = new Date().toISOString();
    target.lastRunAt = nowIso;
    target.nextRunAt = advanceDate(target.nextRunAt, target.frequency, target.intervalValue);
    target.updatedAt = nowIso;

    return res.json({
      data: {
        rule: target,
        spawnedTaskDraft: {
          workspaceId: String(req.workspaceId),
          projectId,
          title: target.title,
          description: target.description,
          status: 'Todo',
          dueDate: target.nextRunAt,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:ruleId', requireWorkspacePermission('tasks:write'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const ruleId = String(req.params.ruleId).trim();

    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectRules(req.workspaceId, projectId);
    const target = list.find((r) => r.id === ruleId);
    if (!target) {
      return res.status(404).json({ error: 'Recurring rule not found.' });
    }

    if (req.body?.isActive !== undefined || req.body?.is_active !== undefined) {
      target.isActive = Boolean(req.body.isActive ?? req.body.is_active);
    }

    if (req.body?.frequency !== undefined) {
      const nextFreq = String(req.body.frequency).trim();
      if (!ALLOWED_FREQUENCIES.includes(nextFreq)) {
        return res.status(400).json({ error: 'Invalid recurrence frequency.' });
      }
      target.frequency = nextFreq;
    }

    if (req.body?.intervalValue !== undefined || req.body?.interval_value !== undefined) {
      target.intervalValue = Math.max(
        1,
        Number.parseInt(req.body.intervalValue ?? req.body.interval_value, 10) || 1
      );
    }

    target.updatedAt = new Date().toISOString();
    return res.json({ data: target });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:ruleId', requireWorkspacePermission('tasks:delete'), async (req, res, next) => {
  try {
    const projectId = String(req.params.projectId).trim();
    const ruleId = String(req.params.ruleId).trim();

    const projectCheck = await verifyProjectWorkspace(req, projectId);
    if (!projectCheck.ok) {
      return res.status(projectCheck.status).json({ error: projectCheck.error });
    }

    const list = getProjectRules(req.workspaceId, projectId);
    const idx = list.findIndex((r) => r.id === ruleId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Recurring rule not found.' });
    }

    const [removed] = list.splice(idx, 1);
    return res.json({ data: removed });
  } catch (err) {
    return next(err);
  }
});

export default router;
