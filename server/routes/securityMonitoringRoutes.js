import { Router } from 'express';
import { recordSecurityEvent, securityStore } from '../services/securityStore.js';

const router = Router({ mergeParams: true });

const ALLOWED_SEVERITIES = new Set(['info', 'warning', 'critical']);

// 58. Monitoring - list events with filters
router.get('/events', (req, res) => {
  const severity = req.query.severity ? String(req.query.severity).toLowerCase() : null;
  const category = req.query.category ? String(req.query.category).toLowerCase() : null;
  const limit = Math.min(Math.max(Number(req.query.limit || 100), 1), 500);

  let events = [...securityStore.securityEvents];
  if (severity) events = events.filter((e) => e.severity === severity);
  if (category) events = events.filter((e) => e.category.toLowerCase() === category);

  events = events.slice(0, limit);
  return res.json({ count: events.length, events });
});

// 58. Monitoring - ingest security event
router.post('/events', (req, res) => {
  const severity = String(req.body?.severity || 'info').toLowerCase();
  const category = String(req.body?.category || '').trim();
  const message = String(req.body?.message || '').trim();

  if (!ALLOWED_SEVERITIES.has(severity)) {
    return res.status(400).json({ error: 'severity must be info, warning, or critical' });
  }
  if (!category || !message) {
    return res.status(400).json({ error: 'category and message are required' });
  }

  const event = recordSecurityEvent({
    severity,
    category,
    message,
    actor: String(req.body?.actor || 'agent').trim(),
    meta: req.body?.meta && typeof req.body.meta === 'object' ? req.body.meta : {},
  });

  return res.status(201).json({ event });
});

// 58. Monitoring - aggregated telemetry metrics
router.get('/metrics', (req, res) => {
  const bySeverity = { info: 0, warning: 0, critical: 0 };
  for (const evt of securityStore.securityEvents) {
    if (bySeverity[evt.severity] !== undefined) bySeverity[evt.severity] += 1;
  }

  const activeSessions = [...securityStore.sessions.values()].filter((s) => !s.revokedAt).length;
  const unacknowledgedAlerts = securityStore.alerts.filter((a) => !a.acknowledgedAt).length;
  const pendingDeletions = securityStore.deletionRequests.filter((d) => d.status === 'pending').length;

  return res.json({
    totalEvents: securityStore.securityEvents.length,
    bySeverity,
    activeSessions,
    unacknowledgedAlerts,
    pendingDeletions,
  });
});

export default router;
