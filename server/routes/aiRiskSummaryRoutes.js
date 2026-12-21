import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const risksStore = [];
const summariesStore = [];

function evaluateDeadlineRisk(payload) {
  const totalTasks = Math.max(1, Number(payload.totalTasks) || 10);
  const remainingTasks = Math.max(0, Number(payload.remainingTasks) || 0);
  const blockedTasks = Math.max(0, Number(payload.blockedTasks) || 0);
  const daysRemaining = Math.max(0, Number(payload.daysRemaining) || 0);
  const avgDailyCapacity = Math.max(0.2, Number(payload.avgDailyCapacity) || 1.5);

  const requiredDays = remainingTasks / avgDailyCapacity;
  const scheduleRatio = daysRemaining === 0 ? 2.5 : requiredDays / daysRemaining;
  const blockedRatio = blockedTasks / totalTasks;

  const rawScore = Math.round(scheduleRatio * 42 + blockedRatio * 48 + (daysRemaining <= 2 ? 12 : 0));
  const riskScore = Math.max(5, Math.min(99, rawScore));

  let riskLevel = 'low';
  if (riskScore >= 75) riskLevel = 'critical';
  else if (riskScore >= 55) riskLevel = 'high';
  else if (riskScore >= 30) riskLevel = 'medium';

  const factors = [];
  if (scheduleRatio > 1.15) {
    factors.push(`Remaining work (~${requiredDays.toFixed(1)}d) exceeds window (${daysRemaining}d).`);
  }
  if (blockedTasks > 0) {
    factors.push(`${blockedTasks} blocked task(s) slowing critical path.`);
  }
  if (factors.length === 0) {
    factors.push('Velocity and remaining scope are within expected bounds.');
  }

  const mitigation =
    riskLevel === 'critical' || riskLevel === 'high'
      ? 'Re-scope non-critical items, unblock dependencies first, and add pair review on high-risk tasks.'
      : 'Maintain current sprint cadence and monitor blockers during daily check-ins.';

  return { riskLevel, riskScore, factors, mitigation };
}

router.get('/risks', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = risksStore.filter((r) => (!workspaceId ? true : r.workspaceId === workspaceId));
  return res.json({ data });
});

router.post('/risks/predict', requireAuth, (req, res) => {
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.body?.projectId ? String(req.body.projectId).trim() : null;
  const evaluation = evaluateDeadlineRisk(req.body || {});

  const record = {
    id: `risk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    projectId,
    ...evaluation,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  risksStore.unshift(record);
  return res.status(201).json({ data: record });
});

router.get('/summaries', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = summariesStore.filter((s) =>
    !workspaceId ? true : s.workspaceId === workspaceId
  );
  return res.json({ data });
});

router.post('/summaries/generate', requireAuth, (req, res) => {
  const projectName = String(req.body?.projectName || 'WorkPulse').trim();
  const periodLabel = String(req.body?.periodLabel || 'current-sprint').trim();
  const completedCount = Math.max(0, Number(req.body?.completedCount) || 0);
  const inProgressCount = Math.max(0, Number(req.body?.inProgressCount) || 0);
  const blockers = Array.isArray(req.body?.blockers)
    ? req.body.blockers.map((b) => String(b).trim()).filter(Boolean)
    : [];

  const highlights = [
    `Completed ${completedCount} item(s) in ${periodLabel}.`,
    `${inProgressCount} item(s) currently active in execution.`,
    blockers.length > 0
      ? `Active blockers: ${blockers.join('; ')}.`
      : 'No active blockers reported.',
  ];

  const summaryText = `${projectName} (${periodLabel}): ${highlights.join(' ')}`;

  const record = {
    id: `sum_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    projectId: req.body?.projectId ? String(req.body.projectId).trim() : null,
    periodLabel,
    summaryText,
    highlights,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  summariesStore.unshift(record);
  return res.status(201).json({ data: record });
});

export default router;
