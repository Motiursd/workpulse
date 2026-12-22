import { Router } from 'express';

const router = Router({ mergeParams: true });

// 39. Project Cost Tracking
router.get('/cost', async (req, res) => {
  const rawProjectId = req.params.projectId ?? req.query.projectId;
  let projectId = null;

  if (rawProjectId !== undefined) {
    const parsed = Number(rawProjectId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return res.status(400).json({ error: 'Valid projectId is required' });
    }
    projectId = parsed;
  }

  // TODO: replace with real project_budgets / cost_entries aggregation query
  const breakdown = [
    { category: 'Engineering', budget: 8000, actual: 6400 },
    { category: 'Infrastructure', budget: 2500, actual: 2150 },
    { category: 'QA & Tooling', budget: 1500, actual: 1100 },
  ];

  const totalBudget = breakdown.reduce((sum, item) => sum + item.budget, 0);
  const totalActual = breakdown.reduce((sum, item) => sum + item.actual, 0);
  const remainingBudget = totalBudget - totalActual;
  const variancePercent =
    totalBudget > 0 ? Number((((totalActual - totalBudget) / totalBudget) * 100).toFixed(2)) : 0;

  return res.json({
    projectId,
    currency: 'USD',
    totalBudget,
    totalActual,
    remainingBudget,
    variancePercent,
    breakdown,
  });
});

export default router;

