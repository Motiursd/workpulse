import { Router } from 'express';

const router = Router({ mergeParams: true });

const auditLogs = [
  {
    id: 1,
    actor: 'Motiur',
    action: 'workspace.created',
    target: 'WorkPulse HQ',
    metadata: { plan: 'enterprise' },
    createdAt: '2026-12-20T09:00:00.000Z',
  },
];
let nextAuditId = 2;

// 50. Organization-Level Audit Logs - list with filters
router.get('/audit-logs', (req, res) => {
  const actor = req.query.actor ? String(req.query.actor).toLowerCase() : null;
  const action = req.query.action ? String(req.query.action).toLowerCase() : null;

  let logs = [...auditLogs];
  if (actor) logs = logs.filter((l) => l.actor.toLowerCase().includes(actor));
  if (action) logs = logs.filter((l) => l.action.toLowerCase().includes(action));

  return res.json({ count: logs.length, logs });
});

// 50. Organization-Level Audit Logs - record event
router.post('/audit-logs', (req, res) => {
  const actor = String(req.body.actor || '').trim();
  const action = String(req.body.action || '').trim();
  const target = String(req.body.target || '').trim();

  if (!actor || !action || !target) {
    return res.status(400).json({ error: 'actor, action, and target are required' });
  }

  const entry = {
    id: nextAuditId++,
    actor,
    action,
    target,
    metadata: req.body.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {},
    createdAt: new Date().toISOString(),
  };

  auditLogs.unshift(entry);
  return res.status(201).json({ log: entry });
});

export default router;
