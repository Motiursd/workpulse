import { Router } from 'express';

const router = Router({ mergeParams: true });

// 40. Resource Utilization Reports
router.get('/utilization', async (req, res) => {
  const rawProjectId = req.params.projectId ?? req.query.projectId;
  let projectId = null;

  if (rawProjectId !== undefined) {
    const parsed = Number(rawProjectId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return res.status(400).json({ error: 'Valid projectId is required' });
    }
    projectId = parsed;
  }

  // TODO: replace with real capacity / allocations / time_entries aggregation query
  const members = [
    { memberId: 1, name: 'Motiur', role: 'Full-Stack', capacityHours: 40, allocatedHours: 36 },
    { memberId: 2, name: 'Abrar', role: 'Backend / DevOps', capacityHours: 40, allocatedHours: 42 },
    { memberId: 3, name: 'Nadia', role: 'Frontend / QA', capacityHours: 40, allocatedHours: 30 },
  ].map((member) => ({
    ...member,
    utilizationPercent: Number(
      ((member.allocatedHours / member.capacityHours) * 100).toFixed(1)
    ),
    status:
      member.allocatedHours > member.capacityHours
        ? 'overallocated'
        : member.allocatedHours < member.capacityHours * 0.75
          ? 'underutilized'
          : 'balanced',
  }));

  const totalCapacityHours = members.reduce((sum, m) => sum + m.capacityHours, 0);
  const totalAllocatedHours = members.reduce((sum, m) => sum + m.allocatedHours, 0);
  const averageUtilizationPercent = Number(
    ((totalAllocatedHours / totalCapacityHours) * 100).toFixed(1)
  );

  return res.json({
    projectId,
    totalCapacityHours,
    totalAllocatedHours,
    averageUtilizationPercent,
    members,
  });
});

export default router;
