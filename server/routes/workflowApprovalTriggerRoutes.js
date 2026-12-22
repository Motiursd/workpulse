import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const approvalsStore = [];
const triggerRunsStore = [];

router.get('/approvals', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const status = String(req.query?.status || '').trim().toLowerCase();
  const data = approvalsStore.filter((a) => {
    if (workspaceId && a.workspaceId !== workspaceId) return false;
    if (status && a.status !== status) return false;
    return true;
  });
  return res.json({ data });
});

router.post('/approvals', requireAuth, (req, res) => {
  const entityType = String(req.body?.entityType || '').trim();
  const entityId = String(req.body?.entityId || '').trim();
  const approverUserId = String(req.body?.approverUserId || '').trim();

  if (!entityType || !entityId || !approverUserId) {
    return res
      .status(400)
      .json({ error: 'entityType, entityId, and approverUserId are required.' });
  }

  const record = {
    id: `apr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    entityType,
    entityId,
    approverUserId,
    status: 'pending',
    note: String(req.body?.note || '').trim(),
    requestedBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
    decidedAt: null,
  };

  approvalsStore.unshift(record);
  return res.status(201).json({ data: record });
});

router.post('/approvals/:approvalId/decision', requireAuth, (req, res) => {
  const decision = String(req.body?.decision || '').trim().toLowerCase();
  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be approved or rejected.' });
  }

  const item = approvalsStore.find((a) => a.id === req.params.approvalId);
  if (!item) {
    return res.status(404).json({ error: 'Approval request not found.' });
  }

  item.status = decision;
  item.note = String(req.body?.note ?? item.note).trim();
  item.decidedBy = String(req.user?.id || 'anonymous').trim();
  item.decidedAt = new Date().toISOString();

  return res.json({ data: item });
});

router.get('/triggers/runs', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = triggerRunsStore.filter((r) =>
    !workspaceId ? true : r.workspaceId === workspaceId
  );
  return res.json({ data });
});

router.post('/triggers/dispatch', requireAuth, (req, res) => {
  const triggerName = String(req.body?.triggerName || '').trim();
  if (!triggerName) {
    return res.status(400).json({ error: 'triggerName is required.' });
  }

  const actions = Array.isArray(req.body?.actions) ? req.body.actions : [];
  const payload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {};

  const executedActions = (actions.length > 0 ? actions : [{ type: 'notify_team' }]).map(
    (action, index) => ({
      step: index + 1,
      type: String(action?.type || action || 'custom_action'),
      status: 'executed',
    })
  );

  const record = {
    id: `trun_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    workflowId: req.body?.workflowId ? String(req.body.workflowId).trim() : null,
    triggerName,
    payload,
    executedActions,
    status: 'completed',
    triggeredBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  triggerRunsStore.unshift(record);
  return res.status(201).json({ data: record });
});

export default router;
