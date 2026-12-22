import { Router } from 'express';

const router = Router({ mergeParams: true });

// In-memory rate config until wired to PostgreSQL project_billing_settings / time_entries
const projectRates = new Map([[1, 65]]);

// 42. Billable Hours Tracking - summary & breakdown
router.get('/billable-hours', (req, res) => {
  const rawProjectId = req.params.projectId ?? req.query.projectId;
  let projectId = 1;

  if (rawProjectId !== undefined) {
    const parsed = Number(rawProjectId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return res.status(400).json({ error: 'Valid projectId is required' });
    }
    projectId = parsed;
  }

  const hourlyRate = Number(req.query.rate ?? projectRates.get(projectId) ?? 65);
  if (!Number.isFinite(hourlyRate) || hourlyRate <= 0) {
    return res.status(400).json({ error: 'Valid hourlyRate is required' });
  }

  // TODO: replace with real time_entries aggregation grouped by member & billable flag
  const members = [
    { memberId: 1, name: 'Motiur', billableHours: 28, nonBillableHours: 6 },
    { memberId: 2, name: 'Abrar', billableHours: 24, nonBillableHours: 8 },
    { memberId: 3, name: 'Nadia', billableHours: 18, nonBillableHours: 5 },
  ].map((member) => ({
    ...member,
    totalHours: member.billableHours + member.nonBillableHours,
    billableAmount: Number((member.billableHours * hourlyRate).toFixed(2)),
  }));

  const totalBillableHours = members.reduce((sum, m) => sum + m.billableHours, 0);
  const totalNonBillableHours = members.reduce((sum, m) => sum + m.nonBillableHours, 0);
  const totalHours = totalBillableHours + totalNonBillableHours;
  const billableRatioPercent =
    totalHours > 0 ? Number(((totalBillableHours / totalHours) * 100).toFixed(1)) : 0;
  const estimatedRevenue = Number((totalBillableHours * hourlyRate).toFixed(2));

  return res.json({
    projectId,
    currency: 'USD',
    hourlyRate,
    totalBillableHours,
    totalNonBillableHours,
    totalHours,
    billableRatioPercent,
    estimatedRevenue,
    members,
  });
});

// 42. Billable Hours Tracking - update default hourly rate
router.patch('/billable-hours/rate', (req, res) => {
  const projectId = Number(req.params.projectId ?? req.body.projectId ?? 1);
  const hourlyRate = Number(req.body.hourlyRate);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Valid projectId is required' });
  }
  if (!Number.isFinite(hourlyRate) || hourlyRate <= 0 || hourlyRate > 10000) {
    return res.status(400).json({ error: 'hourlyRate must be between 0 and 10000' });
  }

  projectRates.set(projectId, hourlyRate);
  return res.json({ projectId, hourlyRate });
});

export default router;
