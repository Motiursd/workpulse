import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_STATUSES = ['planned', 'active', 'completed', 'cancelled'];
const sprintStore = new Map();

function getProjectSprints(projectId) {
  if (!sprintStore.has(projectId)) {
    sprintStore.set(projectId, []);
  }
  return sprintStore.get(projectId);
}

router.get('/', requireAuth, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const list = getProjectSprints(projectId);
  return res.json({ data: list });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const name = String(req.body?.name || '').trim();
  const goal = String(req.body?.goal || '').trim();
  const startDate = String(req.body?.startDate ?? req.body?.start_date ?? '').trim();
  const endDate = String(req.body?.endDate ?? req.body?.end_date ?? '').trim();
  const capacityPoints = Math.max(0, Number.parseInt(req.body?.capacityPoints ?? req.body?.capacity_points ?? '0', 10) || 0);

  if (!projectId || !name || !startDate || !endDate || Number.isNaN(Date.parse(startDate)) || Number.isNaN(Date.parse(endDate))) {
    return res.status(400).json({ error: 'Valid name, startDate, and endDate are required.' });
  }
  if (new Date(endDate).getTime() < new Date(startDate).getTime()) {
    return res.status(400).json({ error: 'endDate cannot be earlier than startDate.' });
  }

  const list = getProjectSprints(projectId);
  const record = {
    id: `spr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectId,
    name,
    goal,
    status: 'planned',
    startDate: new Date(startDate).toISOString(),
    endDate: new Date(endDate).toISOString(),
    capacityPoints,
    tasks: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  list.push(record);
  return res.status(201).json({ data: record });
});

router.patch('/:sprintId', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const sprintId = String(req.params.sprintId || '').trim();
  const list = getProjectSprints(projectId);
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
});

router.post('/:sprintId/tasks', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const sprintId = String(req.params.sprintId || '').trim();
  const taskId = String(req.body?.taskId ?? req.body?.task_id ?? '').trim();
  const storyPoints = Math.max(0, Number.parseInt(req.body?.storyPoints ?? req.body?.story_points ?? '0', 10) || 0);

  if (!taskId) {
    return res.status(400).json({ error: 'taskId is required.' });
  }

  const list = getProjectSprints(projectId);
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
});

router.delete('/:sprintId/tasks/:taskId', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const sprintId = String(req.params.sprintId || '').trim();
  const taskId = String(req.params.taskId || '').trim();

  const list = getProjectSprints(projectId);
  const target = list.find((s) => s.id === sprintId);
  if (!target) {
    return res.status(404).json({ error: 'Sprint not found.' });
  }

  target.tasks = target.tasks.filter((t) => t.taskId !== taskId);
  target.updatedAt = new Date().toISOString();
  return res.json({ data: target });
});

export default router;
