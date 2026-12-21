import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const snapshotsStore = [];

function computeCompositeScore(row) {
  const completedWeight = Math.min(40, Number(row.completedTasks || 0) * 2);
  const onTimeWeight = Math.min(35, Number(row.onTimeRatePct || 0) * 0.35);
  const velocityWeight = Math.min(25, Number(row.velocityPoints || 0) * 0.5);
  return Number((completedWeight + onTimeWeight + velocityWeight).toFixed(1));
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const periodLabel = String(req.query?.periodLabel || req.query?.period || '').trim();

  const filtered = snapshotsStore.filter((item) => {
    if (workspaceId && String(item.workspaceId) !== workspaceId) return false;
    if (periodLabel && String(item.periodLabel) !== periodLabel) return false;
    return true;
  });

  const ranked = filtered
    .map((item) => ({
      ...item,
      compositeScore: computeCompositeScore(item),
    }))
    .sort((a, b) => b.compositeScore - a.compositeScore)
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));

  return res.json({ data: ranked });
});

router.post('/', requireAuth, (req, res) => {
  const recordedBy = String(req.user?.id || 'anonymous').trim();
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const periodLabel = String(req.body?.periodLabel ?? req.body?.period ?? '').trim();
  const teamName = String(req.body?.teamName ?? req.body?.team ?? '').trim();
  const completedTasks = Math.max(0, Number.parseInt(String(req.body?.completedTasks ?? '0'), 10) || 0);
  const onTimeRatePct = Math.min(100, Math.max(0, Number(req.body?.onTimeRatePct ?? 0) || 0));
  const velocityPoints = Math.max(0, Number.parseInt(String(req.body?.velocityPoints ?? '0'), 10) || 0);
  const avgCycleHours = Math.max(0, Number(req.body?.avgCycleHours ?? 0) || 0);

  if (!periodLabel || !teamName) {
    return res.status(400).json({ error: 'periodLabel and teamName are required.' });
  }

  const record = {
    id: `perf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    periodLabel,
    teamName,
    completedTasks,
    onTimeRatePct: Number(onTimeRatePct.toFixed(2)),
    velocityPoints,
    avgCycleHours: Number(avgCycleHours.toFixed(2)),
    recordedBy,
    createdAt: new Date().toISOString(),
  };

  snapshotsStore.push(record);
  return res.status(201).json({
    data: {
      ...record,
      compositeScore: computeCompositeScore(record),
    },
  });
});

router.delete('/:snapshotId', requireAuth, (req, res) => {
  const id = String(req.params.snapshotId || '').trim();
  const idx = snapshotsStore.findIndex((item) => item.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Performance snapshot not found.' });
  }

  const [removed] = snapshotsStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
