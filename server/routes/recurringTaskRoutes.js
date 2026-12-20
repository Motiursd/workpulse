import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_FREQUENCIES = ['daily', 'weekly', 'biweekly', 'monthly', 'custom'];
const recurringStore = new Map();

function getProjectRules(projectId) {
  if (!recurringStore.has(projectId)) {
    recurringStore.set(projectId, []);
  }
  return recurringStore.get(projectId);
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

router.get('/', requireAuth, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  return res.json({ data: getProjectRules(projectId) });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const frequency = String(req.body?.frequency || 'weekly').trim();
  const intervalValue = Math.max(1, Number.parseInt(req.body?.intervalValue ?? req.body?.interval_value ?? '1', 10) || 1);
  const daysOfWeek = String(req.body?.daysOfWeek ?? req.body?.days_of_week ?? '').trim();
  const nextRunAt = String(req.body?.nextRunAt ?? req.body?.next_run_at ?? '').trim();

  if (!projectId || !title || !nextRunAt || Number.isNaN(Date.parse(nextRunAt))) {
    return res.status(400).json({ error: 'Valid title and nextRunAt are required.' });
  }
  if (!ALLOWED_FREQUENCIES.includes(frequency)) {
    return res.status(400).json({ error: 'Invalid recurrence frequency.' });
  }

  const list = getProjectRules(projectId);
  const record = {
    id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectId,
    title,
    description,
    frequency,
    intervalValue,
    daysOfWeek,
    nextRunAt: new Date(nextRunAt).toISOString(),
    lastRunAt: null,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  list.push(record);
  return res.status(201).json({ data: record });
});

router.post('/:ruleId/trigger', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const ruleId = String(req.params.ruleId || '').trim();
  const list = getProjectRules(projectId);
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
        projectId,
        title: target.title,
        description: target.description,
        status: 'Todo',
        dueDate: target.nextRunAt,
      },
    },
  });
});

router.patch('/:ruleId', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const ruleId = String(req.params.ruleId || '').trim();
  const list = getProjectRules(projectId);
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
    target.intervalValue = Math.max(1, Number.parseInt(req.body.intervalValue ?? req.body.interval_value, 10) || 1);
  }

  target.updatedAt = new Date().toISOString();
  return res.json({ data: target });
});

router.delete('/:ruleId', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const ruleId = String(req.params.ruleId || '').trim();
  const list = getProjectRules(projectId);
  const idx = list.findIndex((r) => r.id === ruleId);

  if (idx === -1) {
    return res.status(404).json({ error: 'Recurring rule not found.' });
  }

  const [removed] = list.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
