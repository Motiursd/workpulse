import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const ALLOWED_STATUSES = ['Todo', 'In Progress', 'Completed'];
const subtaskStore = new Map();

function getSubtasksForParent(parentTaskId) {
  if (!subtaskStore.has(parentTaskId)) {
    subtaskStore.set(parentTaskId, []);
  }
  return subtaskStore.get(parentTaskId);
}

router.get('/', requireAuth, (req, res) => {
  const parentTaskId = String(req.params.taskId || '').trim();
  const list = getSubtasksForParent(parentTaskId)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return res.json({ data: list });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const parentTaskId = String(req.params.taskId || '').trim();
  const title = String(req.body?.title || '').trim();
  const status = String(req.body?.status || 'Todo').trim();
  const depth = Math.min(5, Math.max(1, Number.parseInt(req.body?.depth ?? '1', 10) || 1));

  if (!parentTaskId || !title) {
    return res.status(400).json({ error: 'Parent task id and title are required.' });
  }
  if (!ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid subtask status.' });
  }

  const list = getSubtasksForParent(parentTaskId);
  const record = {
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    parentTaskId,
    title,
    status,
    depth,
    sortOrder: list.length,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  list.push(record);
  return res.status(201).json({ data: record });
});

router.patch('/:subtaskId', requireAuth, requireAdmin, (req, res) => {
  const parentTaskId = String(req.params.taskId || '').trim();
  const subtaskId = String(req.params.subtaskId || '').trim();
  const list = getSubtasksForParent(parentTaskId);
  const target = list.find((s) => s.id === subtaskId);

  if (!target) {
    return res.status(404).json({ error: 'Subtask not found.' });
  }

  if (req.body?.title !== undefined) {
    const nextTitle = String(req.body.title).trim();
    if (!nextTitle) {
      return res.status(400).json({ error: 'Title cannot be empty.' });
    }
    target.title = nextTitle;
  }

  if (req.body?.status !== undefined) {
    const nextStatus = String(req.body.status).trim();
    if (!ALLOWED_STATUSES.includes(nextStatus)) {
      return res.status(400).json({ error: 'Invalid subtask status.' });
    }
    target.status = nextStatus;
  }

  if (req.body?.sortOrder !== undefined) {
    const nextOrder = Number.parseInt(req.body.sortOrder, 10);
    if (!Number.isNaN(nextOrder) && nextOrder >= 0) {
      target.sortOrder = nextOrder;
    }
  }

  target.updatedAt = new Date().toISOString();
  return res.json({ data: target });
});

router.delete('/:subtaskId', requireAuth, requireAdmin, (req, res) => {
  const parentTaskId = String(req.params.taskId || '').trim();
  const subtaskId = String(req.params.subtaskId || '').trim();
  const list = getSubtasksForParent(parentTaskId);
  const idx = list.findIndex((s) => s.id === subtaskId);

  if (idx === -1) {
    return res.status(404).json({ error: 'Subtask not found.' });
  }

  const [removed] = list.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
