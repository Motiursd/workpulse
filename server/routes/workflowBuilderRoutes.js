import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const workflowsStore = [];
const assignmentRulesStore = new Map();

function getScopeKey(req) {
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = String(req.params?.projectId || req.body?.projectId || 'global').trim();
  return `${workspaceId}::${projectId}`;
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();
  const data = workflowsStore.filter((w) => {
    if (workspaceId && w.workspaceId !== workspaceId) return false;
    if (projectId && w.projectId !== projectId) return false;
    return true;
  });
  return res.json({ data });
});

router.post('/', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const triggerType = String(req.body?.triggerType || '').trim();
  const actions = Array.isArray(req.body?.actions) ? req.body.actions : [];

  if (!name || !triggerType) {
    return res.status(400).json({ error: 'name and triggerType are required.' });
  }
  if (actions.length === 0) {
    return res.status(400).json({ error: 'At least one action is required.' });
  }

  const record = {
    id: `wf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    projectId: req.params?.projectId || (req.body?.projectId ? String(req.body.projectId).trim() : null),
    name,
    triggerType,
    triggerConfig: req.body?.triggerConfig || {},
    actions,
    isActive: req.body?.isActive !== false,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  workflowsStore.unshift(record);
  return res.status(201).json({ data: record });
});

router.patch('/:workflowId/toggle', requireAuth, (req, res) => {
  const item = workflowsStore.find((w) => w.id === req.params.workflowId);
  if (!item) {
    return res.status(404).json({ error: 'Workflow not found.' });
  }
  item.isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !item.isActive;
  return res.json({ data: item });
});

router.put('/auto-assign/rule', requireAuth, (req, res) => {
  const pool = Array.isArray(req.body?.assigneePool)
    ? req.body.assigneePool.map((u) => String(u).trim()).filter(Boolean)
    : [];
  if (pool.length === 0) {
    return res.status(400).json({ error: 'assigneePool must contain at least one userId.' });
  }

  const key = getScopeKey(req);
  const rule = {
    key,
    strategy: String(req.body?.strategy || 'round_robin').trim(),
    assigneePool: pool,
    cursorIndex: 0,
    updatedBy: String(req.user?.id || 'anonymous').trim(),
    updatedAt: new Date().toISOString(),
  };
  assignmentRulesStore.set(key, rule);
  return res.json({ data: rule });
});

router.post('/auto-assign/run', requireAuth, (req, res) => {
  const taskId = String(req.body?.taskId || '').trim();
  if (!taskId) {
    return res.status(400).json({ error: 'taskId is required.' });
  }

  const key = getScopeKey(req);
  const existing = assignmentRulesStore.get(key);
  const pool =
    existing?.assigneePool?.length > 0
      ? existing.assigneePool
      : ['member_1', 'member_2', 'member_3'];

  const idx = (existing?.cursorIndex || 0) % pool.length;
  const assignedTo = pool[idx];

  const updatedRule = {
    key,
    strategy: existing?.strategy || 'round_robin',
    assigneePool: pool,
    cursorIndex: (idx + 1) % pool.length,
    updatedBy: String(req.user?.id || 'anonymous').trim(),
    updatedAt: new Date().toISOString(),
  };
  assignmentRulesStore.set(key, updatedRule);

  return res.status(201).json({
    data: {
      taskId,
      assignedTo,
      strategy: updatedRule.strategy,
      assignedAt: new Date().toISOString(),
    },
  });
});

export default router;
