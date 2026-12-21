import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const allocationsStore = [];

function normalizeStatus(status) {
  const value = String(status || 'active').trim().toLowerCase();
  const allowed = new Set(['active', 'completed', 'paused']);
  return allowed.has(value) ? value : 'active';
}

function summarizeByUser(rows) {
  const map = new Map();

  for (const row of rows) {
    const key = `${row.userId}::${row.weekStart}`;
    if (!map.has(key)) {
      map.set(key, {
        userId: row.userId,
        weekStart: row.weekStart,
        allocatedHours: 0,
        capacityHours: row.capacityHours,
        utilizationPct: 0,
        overloaded: false,
        allocationCount: 0,
      });
    }
    const entry = map.get(key);
    entry.allocatedHours = Number((entry.allocatedHours + row.allocatedHours).toFixed(2));
    entry.capacityHours = Math.max(entry.capacityHours, row.capacityHours);
    entry.allocationCount += 1;
    entry.utilizationPct =
      entry.capacityHours > 0
        ? Number(((entry.allocatedHours / entry.capacityHours) * 100).toFixed(1))
        : 0;
    entry.overloaded = entry.allocatedHours > entry.capacityHours;
  }

  return [...map.values()];
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();
  const userId = String(req.query?.userId || '').trim();
  const weekStart = String(req.query?.weekStart || '').trim();

  const data = allocationsStore.filter((item) => {
    if (workspaceId && String(item.workspaceId) !== workspaceId) return false;
    if (projectId && String(item.projectId || '') !== projectId) return false;
    if (userId && String(item.userId) !== userId) return false;
    if (weekStart && String(item.weekStart) !== weekStart) return false;
    return true;
  });

  return res.json({
    data,
    summary: summarizeByUser(data),
  });
});

router.post('/', requireAuth, (req, res) => {
  const userId = String(req.body?.userId || req.user?.id || '').trim();
  const taskTitle = String(req.body?.taskTitle || req.body?.title || '').trim();
  const weekStart = String(req.body?.weekStart || req.body?.week_start || '').trim();
  const allocatedHours = Number(req.body?.allocatedHours ?? req.body?.allocated_hours ?? 0);
  const capacityHours = Number(req.body?.capacityHours ?? req.body?.capacity_hours ?? 40);
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.params?.projectId ?? req.body?.projectId ?? null;
  const taskId = req.body?.taskId ? String(req.body.taskId).trim() : null;

  if (!userId || !taskTitle || !weekStart) {
    return res.status(400).json({ error: 'userId, taskTitle, and weekStart are required.' });
  }
  if (!Number.isFinite(allocatedHours) || allocatedHours < 0) {
    return res.status(400).json({ error: 'allocatedHours must be a non-negative number.' });
  }
  if (!Number.isFinite(capacityHours) || capacityHours <= 0) {
    return res.status(400).json({ error: 'capacityHours must be greater than 0.' });
  }

  const now = new Date().toISOString();
  const record = {
    id: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    projectId,
    userId,
    taskId,
    taskTitle,
    weekStart,
    allocatedHours: Number(allocatedHours.toFixed(2)),
    capacityHours: Number(capacityHours.toFixed(2)),
    status: normalizeStatus(req.body?.status),
    createdAt: now,
    updatedAt: now,
  };

  allocationsStore.push(record);
  return res.status(201).json({ data: record });
});

router.patch('/:allocationId', requireAuth, (req, res) => {
  const allocationId = String(req.params.allocationId || '').trim();
  const record = allocationsStore.find((item) => item.id === allocationId);
  if (!record) {
    return res.status(404).json({ error: 'Workload allocation not found.' });
  }

  if (typeof req.body?.taskTitle === 'string' && req.body.taskTitle.trim()) {
    record.taskTitle = req.body.taskTitle.trim();
  }
  if (req.body?.allocatedHours !== undefined) {
    const hours = Number(req.body.allocatedHours);
    if (!Number.isFinite(hours) || hours < 0) {
      return res.status(400).json({ error: 'allocatedHours must be a non-negative number.' });
    }
    record.allocatedHours = Number(hours.toFixed(2));
  }
  if (req.body?.capacityHours !== undefined) {
    const cap = Number(req.body.capacityHours);
    if (!Number.isFinite(cap) || cap <= 0) {
      return res.status(400).json({ error: 'capacityHours must be greater than 0.' });
    }
    record.capacityHours = Number(cap.toFixed(2));
  }
  if (req.body?.status) {
    record.status = normalizeStatus(req.body.status);
  }
  if (req.body?.weekStart || req.body?.week_start) {
    record.weekStart = String(req.body.weekStart ?? req.body.week_start).trim();
  }

  record.updatedAt = new Date().toISOString();
  return res.json({ data: record });
});

router.delete('/:allocationId', requireAuth, (req, res) => {
  const allocationId = String(req.params.allocationId || '').trim();
  const idx = allocationsStore.findIndex((item) => item.id === allocationId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Workload allocation not found.' });
  }

  const [removed] = allocationsStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
