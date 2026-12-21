import { Router } from 'express';
import { requireAuth } from '../middleware/rbac.js';

const router = Router({ mergeParams: true });

const availabilityStore = [];

function normalizeType(type) {
  const value = String(type || 'available').trim().toLowerCase();
  const allowed = new Set(['available', 'pto', 'out_of_office', 'partial', 'holiday']);
  return allowed.has(value) ? value : 'available';
}

router.get('/', requireAuth, (req, res) => {
  const workspaceId = String(req.query?.workspaceId || '').trim();
  const userId = String(req.query?.userId || '').trim();
  const from = String(req.query?.from || '').trim();
  const to = String(req.query?.to || '').trim();

  const data = availabilityStore.filter((entry) => {
    if (workspaceId && String(entry.workspaceId) !== workspaceId) return false;
    if (userId && String(entry.userId) !== userId) return false;
    if (from && entry.endDate < from) return false;
    if (to && entry.startDate > to) return false;
    return true;
  });

  return res.json({ data });
});

router.post('/', requireAuth, (req, res) => {
  const workspaceId = String(req.body?.workspaceId || req.query?.workspaceId || 'default').trim();
  const userId = String(req.body?.userId || req.user?.id || '').trim();
  const startDate = String(req.body?.startDate || req.body?.start_date || '').trim();
  const endDate = String(req.body?.endDate || req.body?.end_date || '').trim();
  const availabilityType = normalizeType(
    req.body?.availabilityType ?? req.body?.availability_type ?? req.body?.type
  );
  const hoursPerDay = Math.min(
    24,
    Math.max(0, Number(req.body?.hoursPerDay ?? req.body?.hours_per_day ?? (availabilityType === 'available' ? 8 : 0)) || 0)
  );
  const note = String(req.body?.note || '').trim();

  if (!userId || !startDate || !endDate) {
    return res.status(400).json({ error: 'userId, startDate, and endDate are required.' });
  }
  if (Date.parse(endDate) < Date.parse(startDate)) {
    return res.status(400).json({ error: 'endDate must be on or after startDate.' });
  }

  const record = {
    id: `avl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    workspaceId,
    userId,
    startDate,
    endDate,
    availabilityType,
    hoursPerDay,
    note,
    createdAt: new Date().toISOString(),
  };

  availabilityStore.push(record);
  return res.status(201).json({ data: record });
});

router.patch('/:entryId', requireAuth, (req, res) => {
  const id = String(req.params.entryId || '').trim();
  const entry = availabilityStore.find((item) => item.id === id);
  if (!entry) {
    return res.status(404).json({ error: 'Availability entry not found.' });
  }

  if (req.body?.availabilityType || req.body?.type) {
    entry.availabilityType = normalizeType(req.body.availabilityType ?? req.body.type);
  }
  if (req.body?.hoursPerDay !== undefined) {
    entry.hoursPerDay = Math.min(24, Math.max(0, Number(req.body.hoursPerDay) || 0));
  }
  if (typeof req.body?.note === 'string') {
    entry.note = req.body.note.trim();
  }

  return res.json({ data: entry });
});

router.delete('/:entryId', requireAuth, (req, res) => {
  const id = String(req.params.entryId || '').trim();
  const idx = availabilityStore.findIndex((item) => item.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Availability entry not found.' });
  }

  const [removed] = availabilityStore.splice(idx, 1);
  return res.json({ data: removed });
});

export default router;
