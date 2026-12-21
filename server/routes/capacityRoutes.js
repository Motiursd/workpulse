import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const plansStore = [];

function buildMetrics(plan) {
  const members = Array.isArray(plan.members) ? plan.members : [];
  const memberAvailable = members.reduce((sum, m) => sum + Number(m.availableHours || 0), 0);
  const memberAssigned = members.reduce((sum, m) => sum + Number(m.assignedHours || 0), 0);

  const totalCapacityHours =
    members.length > 0 ? Number(memberAvailable.toFixed(2)) : Number(plan.totalCapacityHours || 0);
  const plannedHours =
    members.length > 0 ? Number(memberAssigned.toFixed(2)) : Number(plan.plannedHours || 0);

  const bufferFactor = Math.max(0, 1 - Number(plan.bufferPct || 0) / 100);
  const safeCapacityHours = Number((totalCapacityHours * bufferFactor).toFixed(2));
  const remainingHours = Number((safeCapacityHours - plannedHours).toFixed(2));
  const utilizationPct =
    totalCapacityHours > 0 ? Number(((plannedHours / totalCapacityHours) * 100).toFixed(1)) : 0;

  return {
    ...plan,
    totalCapacityHours,
    plannedHours,
    safeCapacityHours,
    remainingHours,
    utilizationPct,
    isOverbooked: plannedHours > safeCapacityHours,
  };
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const projectId = String(req.params?.projectId || req.query?.projectId || '').trim();

  const data = plansStore
    .filter((p) => {
      if (workspaceId && String(p.workspaceId) !== workspaceId) return false;
      if (projectId && String(p.projectId || '') !== projectId) return false;
      return true;
    })
    .map(buildMetrics);

  return res.json({ data });
});

router.post('/', requireAuth, (req, res) => {
  const createdBy = String(req.user?.id || 'anonymous').trim();
  const sprintName = String(req.body?.sprintName || req.body?.name || '').trim();
  const startDate = String(req.body?.startDate || req.body?.start_date || '').trim();
  const endDate = String(req.body?.endDate || req.body?.end_date || '').trim();
  const bufferPct = Math.min(80, Math.max(0, Number(req.body?.bufferPct ?? 15) || 0));
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const projectId = req.params?.projectId ?? req.body?.projectId ?? null;

  if (!sprintName || !startDate || !endDate) {
    return res.status(400).json({ error: 'sprintName, startDate, and endDate are required.' });
  }
  if (Date.parse(endDate) < Date.parse(startDate)) {
    return res.status(400).json({ error: 'endDate must be on or after startDate.' });
  }

  const rawMembers = Array.isArray(req.body?.members) ? req.body.members : [];
  const members = rawMembers
    .map((m) => ({
      userId: String(m.userId ?? m.user_id ?? '').trim(),
      availableHours: Math.max(0, Number(m.availableHours ?? m.available_hours ?? 40) || 0),
      assignedHours: Math.max(0, Number(m.assignedHours ?? m.assigned_hours ?? 0) || 0),
    }))
    .filter((m) => m.userId);

  const now = new Date().toISOString();
  const plan = {
    id: `cap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    projectId,
    createdBy,
    sprintName,
    startDate,
    endDate,
    bufferPct,
    totalCapacityHours: Math.max(0, Number(req.body?.totalCapacityHours ?? 0) || 0),
    plannedHours: Math.max(0, Number(req.body?.plannedHours ?? 0) || 0),
    members,
    createdAt: now,
    updatedAt: now,
  };

  plansStore.push(plan);
  return res.status(201).json({ data: buildMetrics(plan) });
});

router.patch('/:planId/members', requireAuth, (req, res) => {
  const planId = String(req.params.planId || '').trim();
  const plan = plansStore.find((p) => p.id === planId);
  if (!plan) {
    return res.status(404).json({ error: 'Capacity plan not found.' });
  }

  const userId = String(req.body?.userId || '').trim();
  if (!userId) {
    return res.status(400).json({ error: 'userId is required.' });
  }

  const availableHours = Math.max(0, Number(req.body?.availableHours ?? 40) || 0);
  const assignedHours = Math.max(0, Number(req.body?.assignedHours ?? 0) || 0);

  const existing = plan.members.find((m) => m.userId === userId);
  if (existing) {
    existing.availableHours = availableHours;
    existing.assignedHours = assignedHours;
  } else {
    plan.members.push({ userId, availableHours, assignedHours });
  }

  plan.updatedAt = new Date().toISOString();
  return res.json({ data: buildMetrics(plan) });
});

router.delete('/:planId', requireAuth, (req, res) => {
  const planId = String(req.params.planId || '').trim();
  const idx = plansStore.findIndex((p) => p.id === planId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Capacity plan not found.' });
  }

  const [removed] = plansStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
