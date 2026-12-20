import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_STATUSES = ['planned', 'in_progress', 'completed', 'at_risk'];
const milestoneStore = new Map();

function getProjectMilestones(projectId) {
  if (!milestoneStore.has(projectId)) {
    milestoneStore.set(projectId, []);
  }
  return milestoneStore.get(projectId);
}

router.get('/', requireAuth, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const list = getProjectMilestones(projectId)
    .slice()
    .sort((a, b) => new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime());
  return res.json({ data: list });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const targetDate = String(req.body?.targetDate ?? req.body?.target_date ?? '').trim();
  const status = String(req.body?.status || 'planned').trim();

  if (!projectId || !title || !targetDate || Number.isNaN(Date.parse(targetDate))) {
    return res.status(400).json({ error: 'Valid title and targetDate are required.' });
  }
  if (!ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid milestone status.' });
  }

  const list = getProjectMilestones(projectId);
  const record = {
    id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectId,
    ownerId: req.user?.id ?? null,
    title,
    description,
    targetDate: new Date(targetDate).toISOString(),
    status,
    completedAt: status === 'completed' ? new Date().toISOString() : null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  list.push(record);
  return res.status(201).json({ data: record });
});

router.patch('/:milestoneId', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const milestoneId = String(req.params.milestoneId || '').trim();
  const list = getProjectMilestones(projectId);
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
});

router.delete('/:milestoneId', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const milestoneId = String(req.params.milestoneId || '').trim();
  const list = getProjectMilestones(projectId);
  const idx = list.findIndex((m) => m.id === milestoneId);

  if (idx === -1) {
    return res.status(404).json({ error: 'Milestone not found.' });
  }

  const [removed] = list.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
