import { Router } from 'express';

const router = Router({ mergeParams: true });

// 38. Sprint Velocity Tracking
router.get('/velocity', async (req, res) => {
  const rawProjectId = req.params.projectId ?? req.query.projectId;
  let projectId = null;

  if (rawProjectId !== undefined) {
    const parsed = Number(rawProjectId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return res.status(400).json({ error: 'Valid projectId is required' });
    }
    projectId = parsed;
  }

  const limit = Number(req.query.limit) > 0 ? Math.min(Number(req.query.limit), 20) : 6;

  // TODO: replace with real sprint/story_points aggregation query
  const sprints = [
    { sprint: 'Sprint 1', committedPoints: 32, completedPoints: 28 },
    { sprint: 'Sprint 2', committedPoints: 35, completedPoints: 33 },
    { sprint: 'Sprint 3', committedPoints: 40, completedPoints: 38 },
    { sprint: 'Sprint 4', committedPoints: 38, completedPoints: 36 },
    { sprint: 'Sprint 5', committedPoints: 42, completedPoints: 40 },
    { sprint: 'Sprint 6', committedPoints: 40, completedPoints: 40 },
  ].slice(-limit);

  const totalCompleted = sprints.reduce((sum, item) => sum + item.completedPoints, 0);
  const averageVelocity = Number((totalCompleted / sprints.length).toFixed(2));
  const lastTwo = sprints.slice(-2);
  const trendDelta =
    lastTwo.length === 2 ? lastTwo[1].completedPoints - lastTwo[0].completedPoints : 0;

  return res.json({
    projectId,
    averageVelocity,
    trendDelta,
    sprints,
  });
});

export default router;
