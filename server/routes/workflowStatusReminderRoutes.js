import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const statusTransitionsStore = [];
const remindersStore = [];

const EVENT_STATUS_MAP = {
  pr_opened: 'in_review',
  pr_merged: 'done',
  ci_failed: 'blocked',
  task_started: 'in_progress',
};

router.get('/status-updates', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = statusTransitionsStore.filter((t) =>
    !workspaceId ? true : t.workspaceId === workspaceId
  );
  return res.json({ data });
});

router.post('/status-updates/apply', requireAuth, (req, res) => {
  const taskId = String(req.body?.taskId || '').trim();
  const triggerEvent = String(req.body?.triggerEvent || '').trim().toLowerCase();
  const currentStatus = String(req.body?.currentStatus || 'todo').trim();

  if (!taskId || !triggerEvent) {
    return res.status(400).json({ error: 'taskId and triggerEvent are required.' });
  }

  const nextStatus =
    String(req.body?.targetStatus || '').trim() || EVENT_STATUS_MAP[triggerEvent] || currentStatus;

  const record = {
    id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    taskId,
    fromStatus: currentStatus,
    toStatus: nextStatus,
    triggerEvent,
    updatedBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  statusTransitionsStore.unshift(record);
  return res.status(201).json({ data: record });
});

router.get('/reminders', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = remindersStore.filter((r) =>
    !workspaceId ? true : r.workspaceId === workspaceId
  );
  return res.json({ data });
});

router.post('/reminders/schedule', requireAuth, (req, res) => {
  const taskId = String(req.body?.taskId || '').trim();
  const recipientUserId = String(req.body?.recipientUserId || '').trim();
  const dueAtRaw = req.body?.dueAt;

  if (!taskId || !recipientUserId) {
    return res.status(400).json({ error: 'taskId and recipientUserId are required.' });
  }

  const leadHours = Math.max(1, Math.min(336, Number(req.body?.leadHours) || 24));
  const dueDate = dueAtRaw ? new Date(dueAtRaw) : new Date(Date.now() + 48 * 3600 * 1000);
  if (Number.isNaN(dueDate.getTime())) {
    return res.status(400).json({ error: 'Invalid dueAt timestamp.' });
  }

  const scheduledFor = new Date(dueDate.getTime() - leadHours * 3600 * 1000).toISOString();

  const record = {
    id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    taskId,
    recipientUserId,
    leadHours,
    channel: String(req.body?.channel || 'in_app').trim(),
    status: 'scheduled',
    scheduledFor,
    createdAt: new Date().toISOString(),
  };

  remindersStore.unshift(record);
  return res.status(201).json({ data: record });
});

export default router;
