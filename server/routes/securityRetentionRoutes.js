import crypto from 'node:crypto';
import { Router } from 'express';
import { recordSecurityEvent, securityStore } from '../services/securityStore.js';

const router = Router({ mergeParams: true });

// 60. Retention - read policy
router.get('/retention/policy', (req, res) => {
  return res.json({ policy: securityStore.retentionPolicy });
});

// 60. Retention - update policy
router.put('/retention/policy', (req, res) => {
  const auditLogDays = Number(req.body?.auditLogDays ?? securityStore.retentionPolicy.auditLogDays);
  const sessionLogDays = Number(req.body?.sessionLogDays ?? securityStore.retentionPolicy.sessionLogDays);
  const deletedAccountGraceDays = Number(
    req.body?.deletedAccountGraceDays ?? securityStore.retentionPolicy.deletedAccountGraceDays
  );
  const autoPurgeEnabled =
    req.body?.autoPurgeEnabled !== undefined
      ? Boolean(req.body.autoPurgeEnabled)
      : securityStore.retentionPolicy.autoPurgeEnabled;

  if (
    ![auditLogDays, sessionLogDays, deletedAccountGraceDays].every(
      (n) => Number.isInteger(n) && n >= 1 && n <= 3650
    )
  ) {
    return res.status(400).json({ error: 'Retention periods must be integers between 1 and 3650' });
  }

  securityStore.retentionPolicy = {
    auditLogDays,
    sessionLogDays,
    deletedAccountGraceDays,
    autoPurgeEnabled,
    updatedAt: new Date().toISOString(),
  };

  recordSecurityEvent({
    severity: 'warning',
    category: 'retention',
    message: 'Updated data retention policy',
    actor: String(req.body?.actor || 'compliance-admin'),
    meta: securityStore.retentionPolicy,
  });

  return res.json({ policy: securityStore.retentionPolicy });
});

// 60. Account Deletion - request deletion with grace period
router.post('/account/deletion-requests', (req, res) => {
  const userId = String(req.body?.userId || '').trim();
  const reason = String(req.body?.reason || 'User requested deletion').trim();

  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }

  const graceDays = securityStore.retentionPolicy.deletedAccountGraceDays;
  const now = new Date();
  const scheduledPurgeAt = new Date(now.getTime() + graceDays * 24 * 60 * 60 * 1000).toISOString();

  const request = {
    id: `del-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    reason,
    status: 'pending',
    requestedAt: now.toISOString(),
    scheduledPurgeAt,
    cancelledAt: null,
  };

  securityStore.deletionRequests.unshift(request);
  recordSecurityEvent({
    severity: 'critical',
    category: 'account_deletion',
    message: `Account deletion requested for ${userId}`,
    actor: userId,
    meta: { requestId: request.id, scheduledPurgeAt },
  });

  return res.status(201).json({ request });
});

// 60. Account Deletion - cancel pending request
router.post('/account/deletion-requests/:id/cancel', (req, res) => {
  const request = securityStore.deletionRequests.find((r) => r.id === req.params.id);
  if (!request) {
    return res.status(404).json({ error: 'Deletion request not found' });
  }
  if (request.status !== 'pending') {
    return res.status(400).json({ error: 'Only pending deletion requests can be cancelled' });
  }

  request.status = 'cancelled';
  request.cancelledAt = new Date().toISOString();

  recordSecurityEvent({
    severity: 'info',
    category: 'account_deletion',
    message: `Cancelled account deletion request ${request.id}`,
    actor: request.userId,
  });

  return res.json({ request });
});

export default router;
