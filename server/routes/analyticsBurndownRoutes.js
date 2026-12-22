import { Router } from 'express';

const router = Router({ mergeParams: true });

// 37. Project Burndown Chart
router.get('/burndown', async (req, res) => {
  const projectId = Number(req.params.projectId || req.query.projectId);
  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Valid projectId is required' });
  }

  const sprintId = req.query.sprintId ? Number(req.query.sprintId) : null;
  const totalPoints = Number(req.query.totalPoints) > 0 ? Number(req.query.totalPoints) : 40;
  const days = Number(req.query.days) > 1 ? Math.min(Number(req.query.days), 30) : 7;

  const completedPattern = [0, 5, 12, 20, 29, 36, 40];
  let cumulativeCompleted = 0;

  const series = Array.from({ length: days }, (_, index) => {
    const step = completedPattern[index] ?? totalPoints;
    cumulativeCompleted = Math.min(totalPoints, step);
    const idealRemaining = Number(
      Math.max(0, totalPoints - (totalPoints * index) / (days - 1)).toFixed(2)
    );
    const actualRemaining = Math.max(0, totalPoints - cumulativeCompleted);

    return {
      day: `Day ${index + 1}`,
      idealRemaining,
      actualRemaining,
      completedPoints: cumulativeCompleted,
    };
  });

  return res.json({
    projectId,
    sprintId,
    totalPoints,
    series,
  });
});

export default router;
