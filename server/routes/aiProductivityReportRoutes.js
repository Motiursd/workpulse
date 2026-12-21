import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const recommendationsStore = [];
const reportsStore = [];

function buildProductivityRecommendations(metrics) {
  const cycleTimeDays = Math.max(0, Number(metrics.avgCycleTimeDays) || 3);
  const reviewWaitHours = Math.max(0, Number(metrics.avgReviewWaitHours) || 12);
  const wipCount = Math.max(0, Number(metrics.wipCount) || 4);
  const focusArea = String(metrics.focusArea || 'delivery').trim();

  const recs = [];
  if (wipCount > 4) {
    recs.push('Cap in-progress tasks per engineer to 2–3 to reduce context switching.');
  }
  if (reviewWaitHours > 8) {
    recs.push('Set a 4-hour PR review SLA and split large PRs into smaller commits.');
  }
  if (cycleTimeDays > 3) {
    recs.push('Break multi-day stories into vertical slices with earlier QA checks.');
  }
  if (recs.length === 0) {
    recs.push('Keep automated CI checks fast and run async standups to protect deep work.');
  }

  const expectedGainPct = Math.max(
    8,
    Math.min(38, Math.round(recs.length * 7 + (wipCount > 5 ? 6 : 0)))
  );

  return { focusArea, recommendations: recs, expectedGainPct };
}

function buildReportMarkdown({ title, reportType, periodLabel, metrics }) {
  const completed = Number(metrics.completedTasks) || 0;
  const open = Number(metrics.openTasks) || 0;
  const blocked = Number(metrics.blockedTasks) || 0;
  const completionRate =
    completed + open > 0 ? Math.round((completed / (completed + open)) * 100) : 0;

  const lines = [
    `# ${title}`,
    `- Type: ${reportType}`,
    `- Period: ${periodLabel}`,
    '',
    '## Key Metrics',
    `- Completed Tasks: ${completed}`,
    `- Open Tasks: ${open}`,
    `- Blocked Tasks: ${blocked}`,
    `- Completion Rate: ${completionRate}%`,
  ];

  return {
    markdownBody: lines.join('\n'),
    metrics: { completedTasks: completed, openTasks: open, blockedTasks: blocked, completionRate },
  };
}

router.get('/recommendations', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = recommendationsStore.filter((r) =>
    !workspaceId ? true : r.workspaceId === workspaceId
  );
  return res.json({ data });
});

router.post('/recommendations/generate', requireAuth, (req, res) => {
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const output = buildProductivityRecommendations(req.body || {});

  const record = {
    id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    ...output,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  recommendationsStore.unshift(record);
  return res.status(201).json({ data: record });
});

router.get('/reports', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const data = reportsStore.filter((r) => (!workspaceId ? true : r.workspaceId === workspaceId));
  return res.json({ data });
});

router.post('/reports/generate', requireAuth, (req, res) => {
  const title = String(req.body?.title || 'Weekly AI Status Report').trim();
  const reportType = String(req.body?.reportType || 'executive').trim();
  const periodLabel = String(req.body?.periodLabel || 'this-week').trim();
  const built = buildReportMarkdown({
    title,
    reportType,
    periodLabel,
    metrics: req.body?.metrics || req.body || {},
  });

  const record = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim(),
    reportType,
    title,
    ...built,
    createdBy: String(req.user?.id || 'anonymous').trim(),
    createdAt: new Date().toISOString(),
  };

  reportsStore.unshift(record);
  return res.status(201).json({ data: record });
});

export default router;
