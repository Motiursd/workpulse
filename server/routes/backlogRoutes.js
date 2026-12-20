import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_BUCKETS = ['product', 'technical_debt', 'bugs', 'ideas'];
const ALLOWED_STATUSES = ['draft', 'refined', 'ready', 'archived'];
const backlogStore = new Map();

function getProjectBacklog(projectId) {
  if (!backlogStore.has(projectId)) {
    backlogStore.set(projectId, []);
  }
  return backlogStore.get(projectId);
}

router.get('/', requireAuth, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const bucket = String(req.query?.bucket || '').trim();
  let list = getProjectBacklog(projectId).slice().sort((a, b) => a.rankOrder - b.rankOrder);
  if (bucket && ALLOWED_BUCKETS.includes(bucket)) {
    list = list.filter((item) => item.bucket === bucket);
  }
  return res.json({ data: list });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const bucket = String(req.body?.bucket || 'product').trim();
  const status = String(req.body?.status || 'ready').trim();
  const priorityScore = Number.parseInt(req.body?.priorityScore ?? req.body?.priority_score ?? '0', 10) || 0;
  const storyPoints = Math.max(0, Number.parseInt(req.body?.storyPoints ?? req.body?.story_points ?? '0', 10) || 0);

  if (!projectId || !title) {
    return res.status(400).json({ error: 'Valid title is required.' });
  }
  if (!ALLOWED_BUCKETS.includes(bucket)) {
    return res.status(400).json({ error: 'Invalid backlog bucket.' });
  }
  if (!ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid backlog status.' });
  }

  const list = getProjectBacklog(projectId);
  const record = {
    id: `bl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectId,
    taskId: req.body?.taskId ?? req.body?.task_id ?? null,
    title,
    description,
    bucket,
    status,
    priorityScore,
    storyPoints,
    rankOrder: list.length,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  list.push(record);
  return res.status(201).json({ data: record });
});

router.patch('/:itemId', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const itemId = String(req.params.itemId || '').trim();
  const list = getProjectBacklog(projectId);
  const target = list.find((item) => item.id === itemId);

  if (!target) {
    return res.status(404).json({ error: 'Backlog item not found.' });
  }

  if (req.body?.title !== undefined) {
    const nextTitle = String(req.body.title).trim();
    if (!nextTitle) return res.status(400).json({ error: 'Title cannot be empty.' });
    target.title = nextTitle;
  }

  if (req.body?.description !== undefined) {
    target.description = String(req.body.description).trim();
  }

  if (req.body?.bucket !== undefined) {
    const nextBucket = String(req.body.bucket).trim();
    if (!ALLOWED_BUCKETS.includes(nextBucket)) {
      return res.status(400).json({ error: 'Invalid backlog bucket.' });
    }
    target.bucket = nextBucket;
  }

  if (req.body?.status !== undefined) {
    const nextStatus = String(req.body.status).trim();
    if (!ALLOWED_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid backlog status.' });
    }
    target.status = nextStatus;
  }

  if (req.body?.priorityScore !== undefined || req.body?.priority_score !== undefined) {
    target.priorityScore = Number.parseInt(req.body.priorityScore ?? req.body.priority_score, 10) || 0;
  }

  if (req.body?.storyPoints !== undefined || req.body?.story_points !== undefined) {
    target.storyPoints = Math.max(0, Number.parseInt(req.body.storyPoints ?? req.body.story_points, 10) || 0);
  }

  if (req.body?.rankOrder !== undefined || req.body?.rank_order !== undefined) {
    const nextRank = Number.parseInt(req.body.rankOrder ?? req.body.rank_order, 10);
    if (!Number.isNaN(nextRank) && nextRank >= 0) {
      target.rankOrder = nextRank;
    }
  }

  target.updatedAt = new Date().toISOString();
  return res.json({ data: target });
});

router.delete('/:itemId', requireAuth, requireAdmin, (req, res) => {
  const projectId = String(req.params.projectId || '').trim();
  const itemId = String(req.params.itemId || '').trim();
  const list = getProjectBacklog(projectId);
  const idx = list.findIndex((item) => item.id === itemId);

  if (idx === -1) {
    return res.status(404).json({ error: 'Backlog item not found.' });
  }

  const [removed] = list.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
